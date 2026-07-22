import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'

const ACCESS_TOKEN_KEY = 'datavault.accessToken'
const USER_ID_KEY = 'datavault.userId'
const WEB_ID_KEY = 'datavault.webId'
const DPOP_KEY_ID = 'datavault.dpopKeyId'

export interface StoredSession {
  accessToken: string
  userId: string
  webId?: string
}

/**
 * Persists the session (JWT + identity) issued by
 * `POST /api/users/login` (see api-gateway's `user.routes.ts` — a dev-only
 * stand-in for a full Solid-OIDC authorization-code exchange; see
 * `useWebOIDC.ts` for the TODO on replacing this).
 */
export async function saveSession(session: StoredSession): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, session.accessToken)
  await SecureStore.setItemAsync(USER_ID_KEY, session.userId)
  if (session.webId) await SecureStore.setItemAsync(WEB_ID_KEY, session.webId)
}

export async function loadSession(): Promise<StoredSession | null> {
  const accessToken = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY)
  const userId = await SecureStore.getItemAsync(USER_ID_KEY)
  if (!accessToken || !userId) return null
  const webId = (await SecureStore.getItemAsync(WEB_ID_KEY)) ?? undefined
  return { accessToken, userId, webId }
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY)
  await SecureStore.deleteItemAsync(USER_ID_KEY)
  await SecureStore.deleteItemAsync(WEB_ID_KEY)
}

/**
 * Generates (once) and returns a per-device DPoP key identifier.
 *
 * TRL 5 scope: this is a stable random identifier used to *tag* outgoing
 * DPoP proof headers, not a real asymmetric keypair with proof-of-possession
 * signing — pod-service's `dpopMiddleware` only parses/logs proofs at this
 * stage rather than enforcing them (see that file's TODO). Full DPoP
 * requires generating and persisting an actual EC keypair (e.g. via a
 * native crypto module) and signing a JWT per-request; that's TRL 6 work,
 * tracked alongside the server-side enforcement TODO.
 */
export async function getOrCreateDpopKeyId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(DPOP_KEY_ID)
  if (existing) return existing
  const id = Crypto.randomUUID()
  await SecureStore.setItemAsync(DPOP_KEY_ID, id)
  return id
}

/** Builds a (TRL 5-simplified) DPoP proof header value — see `getOrCreateDpopKeyId` docstring. */
export function buildDpopProofPlaceholder(keyId: string, method: string, url: string): string {
  const header = { typ: 'dpop+jwt', alg: 'none' }
  const payload = { jti: Crypto.randomUUID(), htm: method, htu: url, iat: Math.floor(Date.now() / 1000), kid: keyId }
  const encode = (obj: unknown) => btoa(JSON.stringify(obj)).replace(/=+$/, '')
  return `${encode(header)}.${encode(payload)}.`
}
