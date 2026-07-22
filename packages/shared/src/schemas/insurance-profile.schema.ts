import { z } from 'zod'
import { VehicleSchema } from './vehicle.schema.js'
import { DriverSchema, AddressSchema } from './driver.schema.js'
import { ClaimSchema } from './claims.schema.js'

/**
 * The full composite shape of a user's insurance-relevant pod data,
 * as fetched by `exchange-service/src/services/pod_client.py` before being
 * fed into `rfq_builder.build_risk_vector`.
 *
 * This is the *only* schema exported here that should ever be used to
 * validate a complete pod read for auction purposes — validating the
 * sub-schemas independently (as the individual `/insurance/*` pod
 * resources do) is fine, but the RFQ builder should validate against this
 * shape to catch missing-primary-driver / empty-vehicle cases early.
 */
export const InsuranceProfileSchema = z.object({
  vehicle: VehicleSchema,
  drivers: z.array(DriverSchema).min(1, 'At least one driver is required'),
  claims: z.array(ClaimSchema).default([]),
  address: AddressSchema,
  coverTypeRequested: z.enum(['comprehensive', 'third_party_fire_theft', 'third_party']),
})

export type InsuranceProfile = z.infer<typeof InsuranceProfileSchema>
