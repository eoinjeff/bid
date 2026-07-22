import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '../config.js'

export interface AuthenticatedRequest extends Request {
  user?: {
    sub: string
    webId?: string
    role: 'consumer' | 'insurer'
  }
}

/**
 * Validates the bearer JWT attached to every authenticated request.
 *
 * This token is the same shape pod-service's `authMiddleware` expects
 * (`{ sub, webId }`, signed with the shared `JWT_SECRET`) plus a `role`
 * claim the gateway uses to pick a rate limit tier (see
 * `rate-limit.middleware.ts`). At TRL 5 there is no full Solid-OIDC
 * token-exchange UI in front of this — `user.routes.ts` mints this token
 * directly for a given userId as a development convenience.
 * TODO: replace direct minting with a real Solid-OIDC authorization-code
 * exchange against pod-service's issuer once the consumer app's login flow
 * is wired up end-to-end (see consumer-app/src/hooks/useWebOIDC.ts).
 */
export function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing bearer token', code: 'AUTH_MISSING_TOKEN' })
    return
  }

  const token = header.slice('Bearer '.length)
  try {
    const payload = jwt.verify(token, config.JWT_SECRET) as {
      sub: string
      webId?: string
      role?: 'consumer' | 'insurer'
    }
    req.user = { sub: payload.sub, webId: payload.webId, role: payload.role ?? 'consumer' }
    next()
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'unknown'
    res.status(401).json({ error: 'Invalid or expired token', code: 'AUTH_INVALID_TOKEN', details: { reason } })
  }
}
