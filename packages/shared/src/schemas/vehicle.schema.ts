import { z } from 'zod'

// Irish vehicle registration format: YY-CC-NNNNNN or YYY-CC-NNNNNN
// e.g. 23-D-12345 or 231-G-99999
const IRISH_REG_REGEX = /^\d{2,3}-[A-Z]{1,2}-\d{1,6}$/

/**
 * Vehicle detail as held in a user's pod at `insurance/vehicle`.
 *
 * This is the raw, PII-adjacent shape (registration plate is a personal
 * identifier under GDPR). The exchange-service's `rfq_builder` derives a
 * `RiskVector` from this — registration itself never leaves the pod.
 */
export const VehicleSchema = z.object({
  registration: z.string().regex(IRISH_REG_REGEX, 'Must be a valid Irish vehicle registration'),
  make: z.string().min(1).max(50),
  model: z.string().min(1).max(100),
  year: z.number().int().min(1990).max(new Date().getFullYear() + 1),
  engineCC: z.number().int().min(500).max(10000),
  fuelType: z.enum(['petrol', 'diesel', 'electric', 'hybrid', 'plugin_hybrid']),
  bodyType: z.enum(['saloon', 'hatchback', 'estate', 'suv', 'coupe', 'convertible', 'van', 'other']),
  estimatedValue: z.number().min(0).max(500000),
  annualMileage: z.number().int().min(0).max(200000),
  parkingType: z.enum(['garage', 'driveway', 'street', 'car_park']),
  modifications: z.boolean().default(false),
  modificationDetails: z.string().max(500).optional(),
  primaryUse: z.enum(['commuting', 'business', 'pleasure', 'mixed']).default('mixed'),
})

export type Vehicle = z.infer<typeof VehicleSchema>
