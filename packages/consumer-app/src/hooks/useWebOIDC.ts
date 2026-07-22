import { useCallback, useEffect, useState } from 'react'
import { clearSession, loadSession, saveSession, type StoredSession } from '../lib/solid-auth.js'

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000'

/**
 * Manages authentication for the consumer app.
 *
 * Full flow (target state):
 *   1. Redirect to pod-service's Solid-OIDC `/auth` endpoint.
 *   2. Handle the redirect callback: exchange the authorization code for
 *      tokens.
 *   3. Store the access token + DPoP keypair in Expo SecureStore.
 *   4. Attach a DPoP proof to every authenticated API request.
 *   5. Refresh the token silently before it expires.
 *
 * TRL 5 scope: steps 3-4 are implemented (`lib/solid-auth.ts`,
 * `lib/pod-client.ts`'s `apiRequest`), but steps 1-2 are replaced by a
 * direct call to `POST /api/users/login` (api-gateway's dev-only token
 * mint) rather than a real authorization-code exchange — there is no
 * hosted login page to redirect to yet. DPoP proof generation is
 * implemented but simplified (no real asymmetric signing yet — see
 * `solid-auth.ts`'s `buildDpopProofPlaceholder` docstring), matching
 * pod-service's relaxed server-side DPoP validation at this TRL.
 * TODO: replace `login()` below with a real redirect + code exchange once
 * pod-service's OIDC provider has a hosted login page (see
 * `pod-service/src/solid/oidc-provider.ts`).
 */
export function useWebOIDC() {
  const [session, setSession] = useState<StoredSession | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadSession()
      .then(setSession)
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (userId: string, webId?: string) => {
    const res = await fetch(`${API_BASE_URL}/api/users/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, webId }),
    })
    if (!res.ok) throw new Error(`Login failed: ${res.status}`)
    const { token } = (await res.json()) as { token: string }

    const newSession: StoredSession = { accessToken: token, userId, webId }
    await saveSession(newSession)
    setSession(newSession)
    return newSession
  }, [])

  const logout = useCallback(async () => {
    await clearSession()
    setSession(null)
  }, [])

  return { session, loading, isAuthenticated: session !== null, login, logout }
}
