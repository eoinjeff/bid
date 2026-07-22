# Auction Mechanics

## Auction model

DataVault runs a **sealed-bid, first-price** auction per RFQ:

1. The AuctioneerAgent broadcasts one RFQ (an anonymised `RiskVector`) to
   every eligible insurer's BidderAgent as a FIPA-ACL `cfp`.
2. Each BidderAgent independently decides whether to bid and at what price
   — with no visibility into competitors' bids (sealed) — within a fixed
   `bidWindowSeconds` (default 30s).
3. At window close, all valid bids are ranked by `proposedPremium`
   ascending (lowest premium to the end user wins the lead) — see
   `AuctionModule.rankBids` in `packages/astra-auction`.
4. The winner is whoever's `proposedPremium` is lowest among valid bids;
   they pay their own bid `bidPrice` (a first-price mechanic — they pay
   what they bid, not the second-lowest bidder's price) as the lead fee.

This is a deliberate simplification for TRL 5. Two other models worth
considering as the platform matures:

- **Second-price (Vickrey-style) lead fee**: winner pays the second-lowest
  `bidPrice`, not their own — theoretically incentivises truthful bidding
  on the *lead fee* dimension (separate from `proposedPremium`, which is
  what the user actually sees and picks). Not implemented; would require a
  change to `AuctionModule.close`/`rankBids` and a corresponding change to
  what `releaseToken` charges.
- **Continuous/rolling auctions**: rather than one fixed bid window per
  RFQ, insurers could maintain standing bids evaluated per-RFQ instantly
  (matches `insurer-dashboard`'s "Standing order" toggle in
  `AgentConfig.tsx`, which is currently a placeholder). This is closer to
  ASTRA's natural BDI reasoning model (a bidder agent with a persistent
  belief base reacting to each RFQ event) than the current one-shot
  request/response framing suggests.

## Bid validation rules

Enforced in `AuctionModule.recordBid` (`validateBid`):

- `proposedPremium > 0`
- `bidPrice >= 0`
- `insurerAgentId` present

This is intentionally minimal at TRL 5 — a real deployment would add:
budget-exhaustion checks (`bid_rules.maxDailyBudget`,
`bid_rules.maxBidsPerHour` — currently only advisory beliefs a BidderAgent
is expected to respect, not enforced by AuctionModule itself), and
plausibility bounds on `proposedPremium` relative to the risk vector (to
catch a misconfigured or compromised agent bidding nonsensically).

## Fraud detection signal taxonomy

Defined in `packages/shared/src/types/auction.types.ts` (`FraudSignal`),
monitored by the (currently stubbed) `FraudAgent.astra`:

| Type | What it means |
|---|---|
| `shill_bid` | A bid that appears designed to manipulate the clearing price rather than genuinely compete (e.g. an insurer's own agent under a different identity bidding just above the real bid to push up perceived value). |
| `collusion_pattern` | Two or more bidders whose bids move in lockstep across many auctions in a way inconsistent with independently-computed pricing. |
| `anomalous_price` | A single bid wildly inconsistent with that bidder's own historical pricing for similar risk vectors. |
| `timing_anomaly` | Bids submitted suspiciously close to the bid-window boundary in a pattern suggesting information leakage between bidders (sealed-bid auctions should show no such correlation). |

## Risk vector field rationale — why PII is excluded at the field level

`rfq_builder.py`'s docstring calls this "the PII firewall" deliberately:
every field on `RiskVector` was chosen because it is genuinely actuarial
(it changes the *risk*, and therefore the *price*), and every omission was
chosen because the corresponding raw field is either directly identifying
or re-identifying in combination:

| Raw pod field | RiskVector field | Why the raw value is excluded |
|---|---|---|
| `dateOfBirth` | `primaryDriverAgeBand` (5 wide bands) | A birth date is close to a unique identifier once combined with postcode; an age band carries the actuarial signal without it. |
| Full postcode / Eircode | `postcodeArea` (routing key only, e.g. `D04`) | A full Eircode identifies a single building. The routing key is still actuarially meaningful (urban/rural, flood risk area, theft rates) without narrowing to a household. |
| Vehicle registration plate | *(excluded entirely)* | A plate is a direct identifier and has no actuarial value beyond what `vehicleAgeYears`/`vehicleValueBand`/`vehicleCategory` already capture. |
| Name, address, phone, email | *(excluded entirely)* | Direct identifiers with zero actuarial content. |
| NCB *documentation* (letters, policy numbers) | `ncbYears` (integer count) | The number of years matters for pricing; the paper trail proving it does not, and often contains prior insurer/policy identifiers. |
| Individual claims (date, type, settlement amount, description) | `claimsLast3Years` (integer count) | Claim *frequency* in the recency window is the actuarial signal; claim *narrative detail* is unnecessary and more identifying. |

If you're adding a new field to `RiskVector`, ask the same two questions
`rfq_builder.py`'s module docstring poses: is this genuinely actuarial, and
is it (or a combination it enables) an identifier in disguise?
