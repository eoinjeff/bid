const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'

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

const TOKEN_STORAGE_KEY = 'datavault.insurer.token'

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY)
}

export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, token)
}

/**
 * Authenticated fetch wrapper for the insurer dashboard.
 *
 * Like the consumer app, there is no full login UI yet — see `App.tsx` for
 * where a token is minted via `POST /api/users/login` (api-gateway's
 * dev-only token mint) using an `insurerId` as the JWT subject and `role:
 * 'insurer'` so `rate-limit.middleware.ts` applies the higher insurer tier.
 */
export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken()
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers })
  if (res.status === 204) return undefined as T

  const body = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError(body?.error ?? `Request failed with ${res.status}`, body?.code ?? 'UNKNOWN_ERROR', res.status)
  }
  return body as T
}

export { API_BASE_URL }
