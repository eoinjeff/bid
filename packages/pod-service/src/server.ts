import express from 'express'
import { config } from './config.js'
import { podRoutes } from './routes/pod.routes.js'
import { identityRoutes } from './routes/identity.routes.js'
import { consentRoutes } from './routes/consent.routes.js'
import { createOidcProvider } from './solid/oidc-provider.js'
import { dpopMiddleware } from './middleware/dpop.middleware.js'

const app = express()

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'pod-service', time: new Date().toISOString() })
})

// Mounted under /oidc rather than Express's root: oidc-provider is a Koa
// application under the hood, and its callback() never calls next() — if
// mounted at root with app.use(), it swallows every request (including
// /health and every /api/* route) with its own 404 instead of falling
// through. Scoping it to a path prefix via app.use('/oidc', ...) is the
// standard fix; the Provider's own issuer (in createOidcProvider) is
// constructed with the matching /oidc suffix so its discovery document's
// declared endpoints line up with where Express actually routes them.
const oidcProvider = createOidcProvider()
app.use('/oidc', oidcProvider.callback())

app.use(express.json({ limit: '2mb' }))
app.use(dpopMiddleware)

app.use('/api/pods', podRoutes)
app.use('/api/identity', identityRoutes)
app.use('/api/consent', consentRoutes)

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' })
})

app.listen(config.PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`pod-service listening on :${config.PORT} (env=${config.NODE_ENV})`)
  // eslint-disable-next-line no-console
  console.log(`  CSS_BASE_URL=${config.CSS_BASE_URL}`)
  // eslint-disable-next-line no-console
  console.log(`  OIDC_ISSUER_URL=${config.OIDC_ISSUER_URL}/oidc`)
})
