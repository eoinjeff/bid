import cors from 'cors'

/**
 * Permissive-but-explicit CORS for TRL 5: the consumer app (Expo, various
 * dev origins) and insurer dashboard (Vite dev server) both need to call
 * this gateway from the browser during local development.
 * TODO: lock `origin` down to the deployed app/dashboard origins before
 * production.
 */
export const corsMiddleware = cors({
  origin: true,
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-ID', 'DPoP'],
  exposedHeaders: ['X-Correlation-ID'],
})
