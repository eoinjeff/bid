import { Router } from 'express'
import { config } from '../config.js'

export const healthRoutes = Router()

async function isUp(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) })
    return res.ok
  } catch {
    return false
  }
}

/** GET /health — reports this gateway's own status plus downstream service reachability. */
healthRoutes.get('/health', async (_req, res) => {
  const [podUp, exchangeUp] = await Promise.all([
    isUp(`${config.POD_SERVICE_URL}/health`),
    isUp(`${config.EXCHANGE_SERVICE_URL}/health`),
  ])

  const dependencies = { podService: podUp, exchangeService: exchangeUp }
  const healthy = podUp && exchangeUp

  res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'degraded', dependencies })
})
