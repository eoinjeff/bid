import { createProxyMiddleware } from 'http-proxy-middleware'
import { config } from '../config.js'

/** Proxies to pod-service: pod provisioning, data access, identity, consent. */
export const podProxy = createProxyMiddleware({
  target: config.POD_SERVICE_URL,
  changeOrigin: true,
  ws: true,
})
