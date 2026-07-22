/**
 * A registered insurer within the ASTRA MAS, as tracked by the exchange-service.
 *
 * `id` must match the ASTRA BidderAgent's name exactly — it is the join key
 * between the exchange-service's Postgres row and the agent's REST paths.
 */
export interface InsurerAgent {
  id: string
  /** Display name for UI surfaces. */
  name: string
  /** REST endpoint: POST here to send an RFQ. */
  astraInboxUrl: string
  /** REST endpoint: GET here to check agent belief state. */
  astraStateUrl: string
  registeredAt: string
  active: boolean
}

/**
 * Bid strategy configured via the sell-side SaaS dashboard.
 *
 * Stored in the exchange-service database, then pushed to the corresponding
 * ASTRA BidderAgent's belief base via `PUT /bidders/:id/strategy` — this is
 * the runtime reconfiguration path, no agent restart required.
 */
export interface BidRules {
  insurerAgentId: string
  maxClaimsLast3Years: number
  minNcbYears: number
  excludedAgeBands: string[]
  excludedPostcodeAreas: string[]
  maxVehicleValueBand: string
  /** EUR — starting point for bid calculation. */
  baseLeadPrice: number
  /** Multiplier applied per NCB year, e.g. 1.05. */
  ncbMultiplier: number
  /** EUR deducted per claim in the last 3 years. */
  claimsPenalty: number
  /** If true, bid at ceiling rather than floor of the eligible range. */
  aggressiveMode: boolean
  maxDailyBudget: number
  maxBidsPerHour: number
  updatedAt: string
}
