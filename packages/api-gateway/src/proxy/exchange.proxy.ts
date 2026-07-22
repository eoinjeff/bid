import { createProxyMiddleware } from 'http-proxy-middleware'
import { config } from '../config.js'

/**
 * Proxies to exchange-service: auctions, insurers, webhooks. `ws: true` is
 * required here specifically — `GET /api/auctions/:id/stream` is a
 * WebSocket upgrade (see exchange-service/src/routes/auction_routes.py).
 */
export const exchangeProxy = createProxyMiddleware({
  target: config.EXCHANGE_SERVICE_URL,
  changeOrigin: true,
  ws: true,
})
