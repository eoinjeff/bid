/**
 * Lifecycle status of a single auction round run by the ASTRA AuctioneerAgent.
 *
 * The exchange-service and both frontends treat these as the only valid
 * states — any other string returned by the ASTRA REST layer is a protocol
 * error and should be surfaced, not silently coerced.
 */
export type AuctionStatus =
  | 'pending' // RFQ received, not yet broadcast to agents
  | 'open' // Bid window active — insurer agents receiving RFQ
  | 'closing' // Bid window elapsed, collecting final bids
  | 'closed' // Result determined, winner notified
  | 'cancelled' // No valid bids received or consent revoked mid-auction

/**
 * Anonymised actuarial profile broadcast to insurer BidderAgents.
 *
 * This is the PII firewall boundary made concrete as a type: every field
 * here must be safe to hand to a third-party insurer agent. Raw PII
 * (name, DOB, address, registration plate) lives exclusively in the
 * user's Solid pod and is never represented in this shape — see
 * `exchange-service/src/services/rfq_builder.py` for the enforcement point.
 */
export interface RiskVector {
  vehicleAgeYears: number
  vehicleValueBand: '0-10k' | '10k-20k' | '20k-30k' | '30k-50k' | '50k-75k' | '75k+'
  vehicleCategory: 'saloon' | 'hatchback' | 'estate' | 'suv' | 'coupe' | 'van' | 'other'
  fuelType: 'petrol' | 'diesel' | 'electric' | 'hybrid' | 'plugin_hybrid'
  annualMileageBand: '0-5k' | '5k-10k' | '10k-15k' | '15k-20k' | '20k-30k' | '30k+'
  primaryDriverAgeBand: '18-25' | '26-35' | '36-50' | '51-65' | '65+'
  primaryDriverGender?: 'male' | 'female' | 'not_specified'
  /** No Claims Bonus years (0-9+). */
  ncbYears: number
  claimsLast3Years: number
  penaltyPoints: number
  /** First segment only, e.g. 'D4', 'CO1', 'G1' — never a full postcode. */
  postcodeArea: string
  namedDriverCount: number
  parkingType: 'garage' | 'driveway' | 'street' | 'car_park'
  coverTypeRequested: 'comprehensive' | 'third_party_fire_theft' | 'third_party'
}

/**
 * Request For Quote — the payload the exchange-service POSTs to the ASTRA
 * auctioneer inbox (`POST /auctioneer/inbox`) to start an auction round.
 */
export interface RFQ {
  id: string
  riskVector: RiskVector
  /** Released to the winning insurer only after the auction closes. */
  consentToken: string
  /** Which ASTRA insurer agents are registered and eligible to bid. */
  eligibleInsurerIds: string[]
  /** Bid window duration in seconds. Default 30. */
  bidWindowSeconds: number
  createdAt: string
  expiresAt: string
}

/** A single insurer agent's proposal within an auction round. */
export interface Bid {
  id: string
  auctionId: string
  insurerAgentId: string
  /** Lead fee bid in EUR — what the insurer pays DataVault for this lead. */
  bidPrice: number
  /** Indicative annual premium quoted to the user. */
  proposedPremium: number
  coverType: 'comprehensive' | 'third_party_fire_theft' | 'third_party'
  excess: number
  additionalBenefits?: string[]
  submittedAt: string
  valid: boolean
  invalidReason?: string
}

/** Fraud/anomaly signal raised by the ASTRA FraudAgent for a given auction. */
export interface FraudSignal {
  type: 'shill_bid' | 'collusion_pattern' | 'anomalous_price' | 'timing_anomaly'
  severity: 'low' | 'medium' | 'high'
  detail: string
  flaggedAt: string
}

/** Terminal (or in-progress) state of an auction round, as returned by `GET /auctions/:id`. */
export interface AuctionResult {
  auctionId: string
  rfqId: string
  status: AuctionStatus
  bidsReceived: number
  /** Sorted by `proposedPremium` ascending. */
  rankedBids: Bid[]
  winnerId?: string
  winningBid?: Bid
  fraudFlags: FraudSignal[]
  closedAt?: string
}
