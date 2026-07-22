import { z } from 'zod'
import { Redis } from 'ioredis'

/**
 * All pod-service configuration, validated once at startup. Fail fast and
 * loud on a missing/malformed env var rather than surfacing a confusing
 * error deep inside a request handler.
 */
const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** Community Solid Server base URL, e.g. http://localhost:3000 */
  CSS_BASE_URL: z.string().url(),
  /** WebOIDC issuer — this service acts as the issuer, so this is normally its own public URL. */
  OIDC_ISSUER_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  /** Base path/prefix for pod storage. In dev this mirrors CSS's own storage; kept for parity with the S3-backed production layout. */
  POD_STORAGE_BASE: z.string().min(1),
  /** Signs internal service JWTs (api-gateway <-> pod-service) and is reused as the dev OIDC client secret. */
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
})

export type Config = z.infer<typeof EnvSchema>

function loadConfig(): Config {
  const parsed = EnvSchema.safeParse(process.env)
  if (!parsed.success) {
    // eslint-disable-next-line no-console
    console.error('pod-service: invalid environment configuration:', parsed.error.flatten().fieldErrors)
    process.exit(1)
  }
  return parsed.data
}

export const config = loadConfig()

/** Shared Redis connection: consent-grant TTLs, pod metadata cache, and consent-event pub/sub. */
export const redis = new Redis(config.REDIS_URL)

/**
 * Typed application error. Every route handler catches domain errors of
 * this shape and serialises them to the platform-wide error contract:
 * `{ error: string, code: string, details?: object }`.
 */
export class PodServiceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly httpStatus: number = 500,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'PodServiceError'
  }
}
