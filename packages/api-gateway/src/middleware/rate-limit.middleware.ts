import rateLimit from 'express-rate-limit'
import type { AuthenticatedRequest } from './auth.middleware.js'

function keyBySubject(req: AuthenticatedRequest): string {
  return (req as AuthenticatedRequest).user?.sub ?? req.ip ?? 'anonymous'
}

/** Consumer-facing endpoints (pod/consent/quote access): 100 req/min per JWT subject. */
export const consumerRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 100,
  keyGenerator: keyBySubject,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests', code: 'RATE_LIMITED' },
})

/** Insurer-facing endpoints (dashboard APIs): 1000 req/min per JWT subject. */
export const insurerRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 1000,
  keyGenerator: keyBySubject,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests', code: 'RATE_LIMITED' },
})

// Webhook endpoints (ASTRA -> exchange-service callbacks) are intentionally
// not rate limited here — they're internal-network traffic, not exposed to
// end users, and are exempted in server.ts by simply never applying either
// limiter to the /api/webhooks/* mount.
