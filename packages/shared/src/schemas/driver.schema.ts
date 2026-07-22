import { z } from 'zod'

// Eircode format: 3-character routing key + 4-character unique identifier,
// e.g. "D04 X2Y3". The space is optional on input but we normalise to
// including it when persisting.
const EIRCODE_REGEX = /^[A-Z0-9]{3}\s?[A-Z0-9]{4}$/i

/** Postal address as captured for a driver — this is PII and stays in the pod. */
export const AddressSchema = z.object({
  line1: z.string().min(1).max(200).optional(),
  line2: z.string().max(200).optional(),
  city: z.string().max(100).optional(),
  county: z.string().max(100).optional(),
  postcode: z.string().regex(EIRCODE_REGEX, 'Must be a valid Eircode'),
})

export type Address = z.infer<typeof AddressSchema>

const IRISH_LICENCE_CLASSES = ['AM', 'A1', 'A2', 'A', 'B', 'BE', 'C1', 'C', 'D1', 'D', 'W'] as const

/**
 * Named driver on a policy, as held in a user's pod at `insurance/drivers`.
 *
 * `dateOfBirth` is required here for actuarial derivation (age band, licence
 * duration sanity checks) but is explicitly excluded from `RiskVector` —
 * `rfq_builder._dob_to_age_band` converts it to a band and the raw value
 * never crosses the PII firewall into the auction system.
 */
export const DriverSchema = z.object({
  isPrimary: z.boolean().default(false),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be an ISO 8601 date (YYYY-MM-DD)')
    .refine((dob) => {
      const age = (Date.now() - new Date(dob).getTime()) / (1000 * 60 * 60 * 24 * 365.25)
      return age >= 17 && age <= 100
    }, 'Driver age must be between 17 and 100'),
  licenceClass: z.enum(IRISH_LICENCE_CLASSES),
  licenceYears: z.number().int().min(0).max(80),
  ncbYears: z.number().int().min(0).max(20),
  penaltyPoints: z.number().int().min(0).max(24),
  address: AddressSchema.optional(),
})

export type Driver = z.infer<typeof DriverSchema>
