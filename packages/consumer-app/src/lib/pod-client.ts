import type { ConsentEvent, ConsentGrant, PodConfig } from '@datavault/shared'
import { buildDpopProofPlaceholder, getOrCreateDpopKeyId, loadSession } from './solid-auth.js'

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000'

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/**
 * Shared authenticated fetch wrapper for the whole app — attaches the
 * bearer token and a DPoP proof header to every request. Exported so
 * `exchange-client.ts` reuses the exact same auth/error-handling behaviour
 * rather than re-implementing it.
 */
export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await loadSession()
  const url = `${API_BASE_URL}${path}`
  const keyId = await getOrCreateDpopKeyId()

  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json')
  if (session) headers.set('Authorization', `Bearer ${session.accessToken}`)
  headers.set('DPoP', buildDpopProofPlaceholder(keyId, init.method ?? 'GET', url))

  const res = await fetch(url, { ...init, headers })

  if (res.status === 204) return undefined as T

  const body = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError(body?.error ?? `Request failed with ${res.status}`, body?.code ?? 'UNKNOWN_ERROR', res.status)
  }
  return body as T
}

export async function createPod(userId: string, email: string, displayName: string): Promise<PodConfig> {
  // Unauthenticated by design — see pod-service's pod.routes.ts docstring
  // on POST /api/pods for why: signup can't require a token that doesn't
  // exist yet. `useWebOIDC.login` is called separately, right after this,
  // to obtain one.
  return apiRequest<PodConfig>('/api/pods', { method: 'POST', body: JSON.stringify({ userId, email, displayName }) })
}

export async function getPod(userId: string): Promise<PodConfig> {
  return apiRequest<PodConfig>(`/api/pods/${userId}`)
}

export async function readPodData<T>(userId: string, path: string): Promise<T | null> {
  try {
    return await apiRequest<T>(`/api/pods/${userId}/data/${path}`)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export async function writePodData(userId: string, path: string, data: Record<string, unknown>): Promise<void> {
  await apiRequest(`/api/pods/${userId}/data/${path}`, { method: 'PUT', body: JSON.stringify(data) })
}

export async function grantConsent(params: {
  userId: string
  grantedTo: string
  grantedFields: string[]
  modes: ('Read' | 'Write' | 'Append')[]
  validForHours: number
  purpose: string
}): Promise<ConsentGrant> {
  return apiRequest<ConsentGrant>('/api/consent/grant', { method: 'POST', body: JSON.stringify(params) })
}

export async function revokeConsent(tokenId: string): Promise<void> {
  await apiRequest(`/api/consent/${tokenId}`, { method: 'DELETE' })
}

export async function getActiveGrants(userId: string): Promise<ConsentGrant[]> {
  const { grants } = await apiRequest<{ grants: ConsentGrant[] }>(`/api/consent/${userId}/active`)
  return grants
}

export async function getConsentLog(
  userId: string,
  { limit = 50, offset = 0 }: { limit?: number; offset?: number } = {},
): Promise<{ events: ConsentEvent[]; total: number }> {
  return apiRequest(`/api/consent/${userId}/log?limit=${limit}&offset=${offset}`)
}
