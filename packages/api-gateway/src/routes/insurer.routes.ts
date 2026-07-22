import { Router } from 'express'
import { authMiddleware } from '../middleware/auth.middleware.js'
import { insurerRateLimit } from '../middleware/rate-limit.middleware.js'
import { exchangeProxy } from '../proxy/exchange.proxy.js'

export const insurerRoutes = Router()

/** Sell-side SaaS dashboard APIs — higher rate limit tier than consumer routes. */
insurerRoutes.use('/insurers', insurerRateLimit, authMiddleware, exchangeProxy)
