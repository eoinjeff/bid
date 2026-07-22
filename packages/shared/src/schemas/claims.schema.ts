import { z } from 'zod'

/**
 * A single historical claim, as held in a user's pod at `insurance/claims`.
 *
 * `claims_last_3_years` (a count only) is the sole derivative of this
 * schema that reaches the `RiskVector` — no claim detail, settlement
 * amount, or description is ever broadcast to insurer agents.
 */
export const ClaimSchema = z.object({
  id: z.string().uuid(),
  claimDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be an ISO 8601 date (YYYY-MM-DD)'),
  claimType: z.enum([
    'collision',
    'theft',
    'fire',
    'weather',
    'vandalism',
    'windscreen',
    'third_party_property',
    'third_party_injury',
    'other',
  ]),
  faultStatus: z.enum(['at_fault', 'not_at_fault', 'partial_fault', 'disputed']),
  settlementAmount: z.number().min(0).max(1_000_000),
  description: z.string().max(1000).optional(),
})

export type Claim = z.infer<typeof ClaimSchema>
