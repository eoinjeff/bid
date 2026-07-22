import express from 'express'
import { randomUUID } from 'node:crypto'
import { config } from './config.js'
import { corsMiddleware } from './middleware/cors.middleware.js'
import { userRoutes } from './routes/user.routes.js'
import { quoteRoutes } from './routes/quote.routes.js'
import { insurerRoutes } from './routes/insurer.routes.js'
import { healthRoutes } from './routes/health.routes.js'
import { exchangeProxy } from './proxy/exchange.proxy.js'

const app = express()

app.use(corsMiddleware)

/** Every request gets a correlation ID — generated if absent, passed through if present. */
app.use((req, res, next) => {
  const correlationId = (req.headers['x-correlation-id'] as string | undefined) ?? randomUUID()
  req.headers['x-correlation-id'] = correlationId
  res.setHeader('X-Correlation-ID', correlationId)

  const start = Date.now()
  res.on('finish', () => {
    // eslint-disable-next-line no-console
    console.log(
      JSON.stringify({
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - start,
        correlationId,
      }),
    )
  })
  next()
})

app.use(express.json({ limit: '2mb' }))

app.use(healthRoutes)

// Webhook callbacks from astra-auction (via exchange-service) are internal
// traffic, not user-facing — no auth, no rate limit, matching the routing
// table in the build spec.
app.use('/api/webhooks', exchangeProxy)

app.use('/api', userRoutes)
app.use('/api', quoteRoutes)
app.use('/api', insurerRoutes)

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' })
})

const server = app.listen(config.PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`api-gateway listening on :${config.PORT} (env=${config.NODE_ENV})`)
})

// WebSocket upgrade support for the exchange-service proxy (used by
// GET /api/auctions/:id/stream) — http-proxy-middleware needs the upgrade
// event wired explicitly outside of Express's normal request handling.
server.on('upgrade', exchangeProxy.upgrade)
