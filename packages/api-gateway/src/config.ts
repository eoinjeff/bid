import { z } from 'zod'

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  POD_SERVICE_URL: z.string().url(),
  EXCHANGE_SERVICE_URL: z.string().url(),
  /** Shared with pod-service's JWT_SECRET — both services trust the same internal-service token shape. */
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
})

export type Config = z.infer<typeof EnvSchema>

function loadConfig(): Config {
  const parsed = EnvSchema.safeParse(process.env)
  if (!parsed.success) {
    // eslint-disable-next-line no-console
    console.error('api-gateway: invalid environment configuration:', parsed.error.flatten().fieldErrors)
    process.exit(1)
  }
  return parsed.data
}

export const config = loadConfig()
