import { randomUUID } from 'node:crypto'
import type { ConsentGrant, ConsentEvent } from '@datavault/shared'
import { redis, PodServiceError } from '../config.js'
import { ldpPut, getPod, getSessionFetch } from './pod-provisioner.js'

/**
 * ACLManager handles Web Access Control (WAC) for DataVault.
 *
 * We use WAC rather than ACP for CSS compatibility at this TRL — ACP
 * migration is planned for TRL 7+ once CSS's ACP support matures.
 *
 * Consent grants are time-limited: CSS does not natively support
 * time-limited ACLs, so **Redis is the authoritative source of truth** for
 * whether a grant is currently valid (via TTL-based expiry), and the WAC
 * `.acl` document on the pod resource is a regenerated mirror of whatever
 * is currently active in Redis. `checkAccess` therefore checks Redis
 * directly rather than re-parsing Turtle on every request — the `.acl` file
 * exists so that CSS itself enforces access if ever hit directly, as
 * defence in depth.
 */

const GRANT_KEY = (tokenId: string) => `consent:grant:${tokenId}`
const USER_GRANTS_KEY = (userId: string) => `consent:user:${userId}:grants`
const USER_LOG_KEY = (userId: string) => `consent:user:${userId}:log`
const RESOURCE_GRANTS_KEY = (podUrl: string, resourcePath: string) =>
  `consent:resource:${podUrl}${resourcePath}:grants`
const MAX_LOG_ENTRIES = 1000

interface GrantParams {
  userId: string
  /** WebID of the grantee — an insurer agent or the exchange service itself. */
  granteeWebId: string
  /**
   * Relative pod paths, e.g. ['insurance/vehicle', 'insurance/drivers'].
   * A single ConsentGrant can cover several resources at once (this is how
   * the consumer app grants "vehicle + drivers + claims" in one user
   * action) — each path gets its own ACL entry, but they share one tokenId
   * so they can be revoked together.
   */
  resourcePaths: string[]
  modes: ('Read' | 'Write' | 'Append')[]
  expiresAt: Date
  purpose: string
}

export async function grantAccess(params: GrantParams): Promise<ConsentGrant> {
  const pod = await getPod(params.userId)
  if (!pod) throw new PodServiceError(`Pod not found for user ${params.userId}`, 'POD_NOT_FOUND', 404)

  const tokenId = randomUUID()
  const now = new Date()

  const grant: ConsentGrant = {
    id: tokenId,
    userId: params.userId,
    podUrl: pod.podUrl,
    grantedTo: params.granteeWebId,
    grantedFields: params.resourcePaths,
    modes: params.modes,
    grantedAt: now.toISOString(),
    validUntil: params.expiresAt.toISOString(),
    revoked: false,
    purpose: params.purpose,
  }

  const ttlSeconds = Math.max(1, Math.floor((params.expiresAt.getTime() - now.getTime()) / 1000))

  const multi = redis
    .multi()
    .set(GRANT_KEY(tokenId), JSON.stringify(grant), 'EX', ttlSeconds)
    .sadd(USER_GRANTS_KEY(params.userId), tokenId)
  for (const resourcePath of params.resourcePaths) {
    multi.sadd(RESOURCE_GRANTS_KEY(pod.podUrl, resourcePath), tokenId)
  }
  await multi.exec()

  await Promise.all(
    params.resourcePaths.map((path) => regenerateAcl(params.userId, pod.podUrl, pod.webId, path)),
  )
  await appendConsentEvent(params.userId, pod.podUrl, {
    id: randomUUID(),
    type: 'grant',
    tokenId,
    actor: params.granteeWebId,
    fields: grant.grantedFields,
    timestamp: now.toISOString(),
  })

  return grant
}

export async function revokeAccess(tokenId: string): Promise<void> {
  const raw = await redis.get(GRANT_KEY(tokenId))
  if (!raw) {
    throw new PodServiceError(`No active consent grant with tokenId ${tokenId}`, 'GRANT_NOT_FOUND', 404)
  }
  const grant = JSON.parse(raw) as ConsentGrant
  const pod = await getPod(grant.userId)
  if (!pod) throw new PodServiceError(`Pod not found for user ${grant.userId}`, 'POD_NOT_FOUND', 404)

  const multi = redis.multi().del(GRANT_KEY(tokenId)).srem(USER_GRANTS_KEY(grant.userId), tokenId)
  for (const resourcePath of grant.grantedFields) {
    multi.srem(RESOURCE_GRANTS_KEY(grant.podUrl, resourcePath), tokenId)
  }
  await multi.exec()

  await Promise.all(
    grant.grantedFields.map((path) => regenerateAcl(grant.userId, grant.podUrl, pod.webId, path)),
  )
  await appendConsentEvent(grant.userId, grant.podUrl, {
    id: randomUUID(),
    type: 'revoke',
    tokenId,
    actor: grant.grantedTo,
    fields: grant.grantedFields,
    timestamp: new Date().toISOString(),
  })
}

/**
 * Validates that `agentWebId` currently holds a non-expired, non-revoked
 * grant covering `mode` on `resourcePath`. The pod owner is always
 * implicitly allowed.
 */
export async function checkAccess(
  userId: string,
  podUrl: string,
  ownerWebId: string,
  resourcePath: string,
  agentWebId: string,
  mode: 'Read' | 'Write' | 'Append',
): Promise<boolean> {
  if (agentWebId === ownerWebId) return true

  const tokenIds = await redis.smembers(RESOURCE_GRANTS_KEY(podUrl, resourcePath))
  for (const tokenId of tokenIds) {
    const raw = await redis.get(GRANT_KEY(tokenId))
    if (!raw) continue // expired — Redis TTL already reclaimed it
    const grant = JSON.parse(raw) as ConsentGrant
    if (grant.revoked) continue
    if (grant.grantedTo === agentWebId && grant.modes.includes(mode)) {
      await appendConsentEvent(userId, podUrl, {
        id: randomUUID(),
        type: 'access',
        tokenId,
        actor: agentWebId,
        fields: [resourcePath],
        timestamp: new Date().toISOString(),
        metadata: { mode },
      })
      return true
    }
  }
  return false
}

export async function listActiveGrants(userId: string): Promise<ConsentGrant[]> {
  const tokenIds = await redis.smembers(USER_GRANTS_KEY(userId))
  if (tokenIds.length === 0) return []

  const raws = await redis.mget(tokenIds.map(GRANT_KEY))
  return raws
    .filter((raw): raw is string => raw !== null)
    .map((raw) => JSON.parse(raw) as ConsentGrant)
    .filter((grant) => !grant.revoked)
}

/**
 * Appends a JSON-LD event to `/consent-log/{timestamp}-{eventType}.jsonld`
 * via LDP POST-to-container (the correct LDP idiom for "append": the server
 * mints a new resource under the container rather than an existing one
 * being overwritten, matching the `acl:Append`-only ACL on this container).
 */
export async function appendConsentEvent(userId: string, podUrl: string, event: ConsentEvent): Promise<void> {
  const slug = `${event.timestamp.replace(/[:.]/g, '-')}-${event.type}`
  const authedFetch = await getSessionFetch(userId)
  const res = await authedFetch(`${podUrl}consent-log/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/ld+json', Slug: slug },
    body: JSON.stringify({
      '@context': { '@vocab': 'https://datavault.ie/ns/consent#' },
      ...event,
    }),
  })
  if (!res.ok) {
    throw new PodServiceError(
      `Failed to append consent event to ${podUrl}consent-log/: ${res.status}`,
      'CONSENT_LOG_APPEND_FAILED',
      502,
    )
  }

  await redis
    .multi()
    .lpush(USER_LOG_KEY(userId), JSON.stringify(event))
    .ltrim(USER_LOG_KEY(userId), 0, MAX_LOG_ENTRIES - 1)
    .exec()
}

/** Paginated read of a user's consent audit log, newest first. */
export async function getConsentLog(
  userId: string,
  { limit = 50, offset = 0 }: { limit?: number; offset?: number } = {},
): Promise<{ events: ConsentEvent[]; total: number }> {
  const [raws, total] = await Promise.all([
    redis.lrange(USER_LOG_KEY(userId), offset, offset + limit - 1),
    redis.llen(USER_LOG_KEY(userId)),
  ])
  return { events: raws.map((raw) => JSON.parse(raw) as ConsentEvent), total }
}

/**
 * Rebuilds the WAC `.acl` document for a resource from the currently-active
 * grants in Redis. Called after every grant/revoke so the CSS-enforced ACL
 * never drifts from what Redis considers valid.
 */
async function regenerateAcl(userId: string, podUrl: string, ownerWebId: string, resourcePath: string): Promise<void> {
  const tokenIds = await redis.smembers(RESOURCE_GRANTS_KEY(podUrl, resourcePath))

  // acl:accessTo must be the resource's own absolute IRI. The `.acl`
  // document itself lives at `{resourceUrl}.acl`, so a relative IRI here
  // resolves against *that* document's own location (one level "deeper"
  // than the pod root) — `<./insurance/vehicle>` would wrongly resolve to
  // `.../insurance/insurance/vehicle`. Confirmed against a live CSS
  // instance during this build (WAC silently denied the intended grantee
  // until this was switched to an absolute IRI).
  const resourceUrl = `${podUrl}${resourcePath}`

  const grantBlocks: string[] = []
  for (const tokenId of tokenIds) {
    const raw = await redis.get(GRANT_KEY(tokenId))
    if (!raw) continue
    const grant = JSON.parse(raw) as ConsentGrant
    if (grant.revoked) continue
    const modes = grant.modes.map((m) => `acl:${m}`).join(', ')
    grantBlocks.push(`<#grant-${tokenId}>
    a acl:Authorization;
    acl:agent <${grant.grantedTo}>;
    acl:accessTo <${resourceUrl}>;
    acl:mode ${modes}.`)
  }

  const turtle = `@prefix acl: <http://www.w3.org/ns/auth/acl#>.

<#owner>
    a acl:Authorization;
    acl:agent <${ownerWebId}>;
    acl:accessTo <${resourceUrl}>;
    acl:mode acl:Read, acl:Write, acl:Control.

${grantBlocks.join('\n\n')}
`
  await ldpPut(userId, `${resourceUrl}.acl`, turtle, 'text/turtle')
}
