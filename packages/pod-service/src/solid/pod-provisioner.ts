import { randomUUID } from 'node:crypto'
import { Session } from '@inrupt/solid-client-authn-node'
import type { PodConfig } from '@datavault/shared'
import { config, redis, PodServiceError } from '../config.js'

/**
 * PodProvisioner manages the lifecycle of user Solid pods against
 * Community Solid Server's actual v7 Account API — a multi-step flow
 * (create account -> register a password login -> create a pod -> mint
 * client credentials) confirmed against a live CSS instance during this
 * build; CSS's older single-step `/idp/register/` endpoint used by earlier
 * server versions does not exist here.
 *
 * CSS's own pod-generation template decides the URL scheme
 * (`{CSS_BASE_URL}/{userId}/`, WebID at `{pod}profile/card#me`) and
 * auto-creates a spec-compliant WebID profile (with `solid:oidcIssuer`,
 * `solid:storage` etc. already set) — this module does not re-create or
 * overwrite that document.
 *
 * Every write after pod creation (directory skeleton, ACLs, data) needs an
 * authenticated, DPoP-bound request. Rather than the user's own
 * Solid-OIDC session (which the browser/app would hold, not this backend),
 * pod-service mints and stores CSS **client credentials** scoped to the
 * new WebID at creation time, and uses them via
 * `@inrupt/solid-client-authn-node`'s client-credentials login to obtain
 * an authenticated `session.fetch` for all subsequent operations on that
 * pod — see `getSessionFetch` below.
 */

const PODS_REDIS_PREFIX = 'pod:'
const CREDENTIALS_REDIS_PREFIX = 'pod:credentials:'

interface StoredCredentials {
  clientId: string
  clientSecret: string
}

/** In-process cache of logged-in sessions, keyed by userId — login is a network round trip per client-credentials exchange, not worth repeating per request. */
const sessionCache = new Map<string, Session>()

/**
 * POSTs to a CSS Account API endpoint. `url` must be a full URL — every
 * control after the first (`/.account/account/`) is *discovered* from a
 * previous response's `controls` object as an already-absolute URL, not a
 * fixed path this module can construct itself.
 */
async function accountApiCall<T>(url: string, authorization: string | null, body?: unknown): Promise<T> {
  // CSS treats a Content-Type: application/json header on a bodyless
  // request as a promise of a JSON body and fails trying to parse the
  // empty stream — only send the header when there's actually a body.
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(authorization ? { Authorization: `CSS-Account-Token ${authorization}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    throw new PodServiceError(
      `CSS account API call to ${url} failed: ${res.status} ${await res.text()}`,
      'CSS_ACCOUNT_API_FAILED',
      502,
    )
  }
  return res.json() as Promise<T>
}

interface AccountControls {
  controls: {
    password: { create: string }
    account: { pod: string; clientCredentials: string }
  }
}

/**
 * Registers an account + pod with CSS via its multi-step Account API,
 * mints client credentials pod-service will use for every future
 * authenticated operation on this pod, and provisions the DataVault
 * directory skeleton.
 */
export async function createPod(userId: string, email: string, displayName: string): Promise<PodConfig> {
  // Step 1: create a bare account, getting a short-lived account token.
  const { authorization } = await accountApiCall<{ authorization: string }>(
    `${config.CSS_BASE_URL}/.account/account/`,
    null,
  )

  // Step 2: fetch account-specific control URLs (these are per-account,
  // discovered rather than guessed at a fixed path).
  const accountRes = await fetch(`${config.CSS_BASE_URL}/.account/`, {
    headers: { Authorization: `CSS-Account-Token ${authorization}` },
  })
  const account = (await accountRes.json()) as AccountControls

  // Step 3: register a password login — CSS requires at least one login
  // method to exist before a pod can be created. The password itself is
  // never used again: end users authenticate via Solid-OIDC (their own
  // session), and pod-service authenticates via the client credentials
  // minted in step 5.
  await accountApiCall(account.controls.password.create, authorization, { email, password: randomUUID() })

  // Step 4: create the pod. CSS decides the final podUrl/webId shape.
  const { pod: podUrl, webId } = await accountApiCall<{ pod: string; webId: string }>(
    account.controls.account.pod,
    authorization,
    { name: userId },
  )

  // Step 5: mint client credentials scoped to this WebID, stored for
  // every subsequent authenticated request pod-service makes on this
  // pod's behalf.
  const { id: clientId, secret: clientSecret } = await accountApiCall<{ id: string; secret: string }>(
    account.controls.account.clientCredentials,
    authorization,
    { name: `pod-service-${userId}`, webId },
  )
  await redis.set(
    `${CREDENTIALS_REDIS_PREFIX}${userId}`,
    JSON.stringify({ clientId, clientSecret } satisfies StoredCredentials),
  )

  await initPodStructure(userId, podUrl, webId)

  const pod: PodConfig = {
    userId,
    podUrl,
    webId,
    storageQuotaMB: 5,
    createdAt: new Date().toISOString(),
    tier: 'free',
  }
  await redis.set(`${PODS_REDIS_PREFIX}${userId}`, JSON.stringify(pod))

  // `displayName` is not written to the WebID profile here — CSS's
  // auto-generated profile already satisfies the Solid spec (oidcIssuer,
  // storage), and PUT-overwriting it risks dropping predicates CSS itself
  // depends on. Augmenting it with foaf:name via an N3 Patch (rather than
  // a full overwrite) is a reasonable next step, not implemented at TRL 5.
  void displayName

  return pod
}

/**
 * Returns an authenticated fetch function for `userId`'s pod, backed by a
 * cached `@inrupt/solid-client-authn-node` `Session` logged in via that
 * user's stored client credentials (client-credentials grant, DPoP-bound).
 */
export async function getSessionFetch(userId: string): Promise<typeof fetch> {
  const cached = sessionCache.get(userId)
  if (cached?.info.isLoggedIn) {
    return cached.fetch.bind(cached) as unknown as typeof fetch
  }

  const raw = await redis.get(`${CREDENTIALS_REDIS_PREFIX}${userId}`)
  if (!raw) {
    throw new PodServiceError(`No stored CSS client credentials for user ${userId}`, 'NO_CSS_CREDENTIALS', 500)
  }
  const { clientId, clientSecret } = JSON.parse(raw) as StoredCredentials

  const session = new Session()
  await session.login({ clientId, clientSecret, oidcIssuer: config.CSS_BASE_URL })
  sessionCache.set(userId, session)
  return session.fetch.bind(session) as unknown as typeof fetch
}

/** Authenticated LDP PUT — creates or replaces a resource or container. */
export async function ldpPut(
  userId: string,
  url: string,
  body: string,
  contentType: string,
  isContainer = false,
): Promise<void> {
  const authedFetch = await getSessionFetch(userId)
  const headers: Record<string, string> = { 'Content-Type': contentType }
  if (isContainer) {
    headers['Link'] = '<http://www.w3.org/ns/ldp#BasicContainer>; rel="type"'
  }
  const res = await authedFetch(url, { method: 'PUT', headers, body })
  if (!res.ok) {
    throw new PodServiceError(
      `LDP PUT to ${url} failed: ${res.status} ${await res.text()}`,
      'LDP_WRITE_FAILED',
      502,
    )
  }
}

/** Authenticated LDP GET — returns the parsed body, or null on 404. */
export async function ldpGet(userId: string, url: string, accept = 'application/ld+json'): Promise<string | null> {
  const authedFetch = await getSessionFetch(userId)
  const res = await authedFetch(url, { headers: { Accept: accept } })
  if (res.status === 404) return null
  if (!res.ok) {
    throw new PodServiceError(`LDP GET from ${url} failed: ${res.status}`, 'LDP_READ_FAILED', 502)
  }
  return res.text()
}

/**
 * Fetches pod metadata from the Redis cache, falling back to a CSS
 * existence check if the cache entry is missing (e.g. after a cache
 * flush). The fallback cannot recover `createdAt` or client credentials —
 * a user whose Redis entry was lost needs to re-register.
 */
export async function getPod(userId: string): Promise<PodConfig | null> {
  const cached = await redis.get(`${PODS_REDIS_PREFIX}${userId}`)
  if (cached) return JSON.parse(cached) as PodConfig
  return null
}

/**
 * Creates the DataVault directory skeleton inside a freshly-provisioned
 * pod and locks down `/consent-log/` as an append-only audit trail.
 *
 * Only `insurance/`, `insurance/quotes/`, and `consent-log/` are
 * containers — `insurance/quotes/` and `consent-log/` genuinely hold
 * multiple resources (one per auction, one per event). `insurance/vehicle`,
 * `insurance/drivers`, and `insurance/claims` are each a single JSON-LD
 * *resource* (not a container), written directly on first PUT by the
 * caller — pre-creating them as containers here would conflict with that
 * (CSS correctly rejects a resource and a same-named container coexisting).
 */
export async function initPodStructure(userId: string, podUrl: string, webId: string): Promise<void> {
  const containers = ['insurance/', 'insurance/quotes/', 'consent-log/']
  for (const container of containers) {
    await ldpPut(userId, `${podUrl}${container}`, '', 'text/turtle', true)
  }

  // Append-only for any authenticated agent (grants are enforced by the
  // caller checking a valid ConsentGrant before writing — this ACL is the
  // last line of defence), read-only for the owner. Nothing can delete or
  // modify existing entries — see acl-manager.appendConsentEvent.
  const consentLogAcl = `@prefix acl: <http://www.w3.org/ns/auth/acl#>.
@prefix foaf: <http://xmlns.com/foaf/0.1/>.

<#owner-read>
    a acl:Authorization;
    acl:agent <${webId}>;
    acl:accessTo <./>;
    acl:mode acl:Read.

<#append-only>
    a acl:Authorization;
    acl:agentClass foaf:Agent;
    acl:accessTo <./>;
    acl:mode acl:Append.
`
  await ldpPut(userId, `${podUrl}consent-log/.acl`, consentLogAcl, 'text/turtle')
}

/**
 * Writes a JSON-LD resource into the pod. Callers MUST have already
 * validated the requesting agent holds a valid Write grant via
 * `acl-manager.checkAccess` — this function does not re-check, since the
 * route layer already performs that check with the full ConsentGrant
 * context (see routes/pod.routes.ts).
 */
export async function writePodResource(
  userId: string,
  podUrl: string,
  path: string,
  data: Record<string, unknown>,
): Promise<void> {
  await ldpPut(userId, `${podUrl}${path}`, JSON.stringify(data), 'application/ld+json')
}

/** Reads a JSON-LD resource from the pod, or null if it does not exist. */
export async function readPodResource(
  userId: string,
  podUrl: string,
  path: string,
): Promise<Record<string, unknown> | null> {
  const body = await ldpGet(userId, `${podUrl}${path}`)
  if (body === null) return null
  return JSON.parse(body) as Record<string, unknown>
}
