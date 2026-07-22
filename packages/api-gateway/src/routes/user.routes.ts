import { Router } from 'express'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { config } from '../config.js'
import { authMiddleware } from '../middleware/auth.middleware.js'
import { consumerRateLimit } from '../middleware/rate-limit.middleware.js'
import { podProxy } from '../proxy/pod.proxy.js'

export const userRoutes = Router()

const LoginSchema = z.object({
  userId: z.string().min(1),
  webId: z.string().url().optional(),
})

/**
 * Dev-only token mint, standing in for a real Solid-OIDC authorization-code
 * exchange (see `middleware/auth.middleware.ts`'s TODO). Given a userId,
 * issues the internal-service-shaped JWT every downstream route expects,
 * so the rest of the stack can be exercised without a full login UI.
 */
userRoutes.post('/users/login', (req, res) => {
  const parsed = LoginSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request body', code: 'VALIDATION_ERROR', details: parsed.error.flatten() })
    return
  }
  const token = jwt.sign(
    { sub: parsed.data.userId, webId: parsed.data.webId, role: 'consumer' },
    config.JWT_SECRET,
    { expiresIn: '12h' },
  )
  res.json({ token })
})

// WebID documents must remain publicly dereferenceable per the Solid spec
// — deliberately no auth middleware on this mount.
userRoutes.use('/identity', podProxy)

// POST /api/pods (signup) is deliberately unauthenticated — see
// pod-service's pod.routes.ts for why — so it's proxied ahead of the
// blanket auth-gated mount below, which covers pod data/consent access.
userRoutes.post('/pods', consumerRateLimit, podProxy)
userRoutes.use('/pods', consumerRateLimit, authMiddleware, podProxy)
userRoutes.use('/consent', consumerRateLimit, authMiddleware, podProxy)
