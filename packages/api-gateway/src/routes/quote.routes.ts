import { Router } from 'express'
import { authMiddleware } from '../middleware/auth.middleware.js'
import { consumerRateLimit } from '../middleware/rate-limit.middleware.js'
import { exchangeProxy } from '../proxy/exchange.proxy.js'

export const quoteRoutes = Router()

/** Auction/quote lifecycle — proxied straight through to exchange-service. */
quoteRoutes.use('/auctions', consumerRateLimit, authMiddleware, exchangeProxy)
