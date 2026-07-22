import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { config, PodServiceError } from '../config.js'

/** Attached to `req` once a request has passed internal-service JWT auth. */
export interface AuthenticatedRequest extends Request {
  auth?: {
    sub: string
    webId?: string
  }
}

/**
 * Validates the internal service JWT issued to trusted callers (chiefly the
 * api-gateway, on behalf of an already-authenticated end user). This is
 * distinct from Solid-OIDC — that flow authenticates *end users* to their
 * own pod; this middleware authenticates *service-to-service* calls into
 * pod-service itself.
 */
export function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing bearer token', code: 'AUTH_MISSING_TOKEN' })
    return
  }

  const token = header.slice('Bearer '.length)
  try {
    const payload = jwt.verify(token, config.JWT_SECRET) as { sub: string; webId?: string }
    req.auth = { sub: payload.sub, webId: payload.webId }
    next()
  } catch (err) {
    const details = err instanceof Error ? { reason: err.message } : undefined
    const error = new PodServiceError('Invalid or expired token', 'AUTH_INVALID_TOKEN', 401, details)
    res.status(error.httpStatus).json({ error: error.message, code: error.code, details: error.details })
  }
}
