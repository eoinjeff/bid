# TRL Roadmap

Technology Readiness Level (TRL) assessment using the standard EU
Horizon/EIC 1-9 scale, component by component, plus what's needed to move
each component to the next level.

## What "TRL 5" means for DataVault

TRL 5 = **validation in a relevant environment**: the individual
components work, and the *integration* between them has been validated
end-to-end in a realistic (if not yet production) setting — not just each
piece proven in isolation (that's TRL 3-4). For this build, "relevant
environment" means: a real Solid pod server, a real Postgres/Redis stack,
real HTTP contracts between every service, and a real (if currently
unpopulated) multi-agent auction protocol — as opposed to, say, an
all-in-one script with everything mocked.

## Component-by-component assessment

| Component | TRL | Rationale |
|---|---|---|
| Solid pod infrastructure (pod-service + CSS) | **5** | Real LDP operations against a real Solid server, real WAC-based consent enforcement, validated end-to-end via `scripts/run-demo-auction.py` steps 1-4. |
| Consent grant/audit flow | **5** | Real time-limited grants, real append-only audit log on the user's own pod, validated end-to-end. |
| PII firewall / risk vector construction | **5** | Real transformation logic (`rfq_builder.py`), unit-testable in isolation, validated as part of the same end-to-end run. |
| API gateway (auth, rate limiting, proxying) | **5** | Fully implemented, validated by every other service's traffic passing through it in the demo. |
| Sell-side dashboard (read/config paths) | **4-5** | UI and backing endpoints for strategy configuration and analytics are real and integrated; the *data* they show (bid history, market segments) is necessarily sparse until real auctions run — see "MarketIntel" gap below. |
| Consumer app (pod/consent/data-locker) | **5** | Real integration against pod-service through the gateway. |
| MAMS REST scaffolding (Java modules + resources in `astra-auction`) | **4** | Fully coded against a documented, reasoned-through API contract, but unvalidated against the real `astra-core` runtime — see "What's blocking TRL 5 for the auction engine" below. |
| ASTRA BDI agent logic (`.astra` files) | **1-2** | Structure and intended plans are documented; no implementation exists. This is explicitly the founder's next research/engineering task, not an integration gap. |
| Fraud detection | **1** | Signal taxonomy is designed (`docs/auction-mechanics.md`) but nothing is implemented — depends on FraudAgent, which depends on bids existing at all. |
| Payments (Stripe) | **0** | Stubbed 501 route only, by design (see "WHAT NOT TO BUILD YET" in the original build spec). |
| eIDAS 2.0 verified identity | **0** | Integration points marked with `TODO: eIDAS` comments; no implementation. |

## What's blocking TRL 5 for the auction engine specifically

Two independent things, both called out repeatedly through this codebase
rather than hidden:

1. **`com.astralanguage:astra-core` is not a locally resolvable Maven
   dependency.** It's UCD ASTRA-language research tooling, not published
   to Maven Central. `mvn compile` on `packages/astra-auction` will not
   succeed until the founder installs the real artifact (see that
   package's README, "Getting astra-core").
2. **The `.astra` BDI agent programs are documented stubs.** Even once (1)
   is resolved and the Java scaffolding compiles, no bid will ever be
   produced until `AuctioneerAgent.astra`, `BidderAgent.astra`,
   `FraudAgent.astra`, and `ResultAgent.astra` have their reasoning plans
   implemented — this is the founder's core research IP and was
   deliberately left undone rather than faked with a simulated bidding
   algorithm in Java (a decision made explicitly during this build, to
   keep the "genuine multi-agent system" claim honest).

## Path to TRL 6

TRL 6 = demonstration in a relevant environment with a more complete,
integrated prototype. For DataVault specifically:

- Resolve the two blockers above — a working end-to-end auction with real
  BDI bidding logic is the single highest-value next step.
- Full DPoP enforcement (currently relaxed both client- and server-side —
  see `pod-service/src/middleware/dpop.middleware.ts` and
  `consumer-app/src/lib/solid-auth.ts`).
- Replace the dev-only `POST /api/users/login` token mint with a real
  Solid-OIDC authorization-code exchange (see
  `pod-service/src/solid/oidc-provider.ts` and
  `consumer-app/src/hooks/useWebOIDC.ts`).
- Push-based (webhook) auction-event delivery as the primary path, with
  polling purely as a fallback (currently polling is the primary path for
  the consumer app and dashboard — see `docs/architecture.md`).
- Segment-level market analytics (`insurer-dashboard`'s `MarketIntel.tsx`
  currently has no backing aggregate endpoint — see `useMarketData.ts`'s
  TODO).

## Path to TRL 7+

TRL 7 = demonstration in an *operational* environment (production-like
load, real users, real insurers). Requires: Stripe lead-fee billing, ACP
migration (see `docs/solid-protocol.md`), eIDAS 2.0 verified claims, GDPR
full-account-erasure (`DELETE /api/pods/:userId`, currently 501),
multi-tenancy hardening, real push/SMS notifications, and horizontal
scaling for the ASTRA runtime (currently single-instance — see
`infrastructure/aws/cdk/lib/astra-stack.ts`'s docstring on why).

## EIC Accelerator workpackage mapping

For grant-reporting purposes, this build maps roughly to:

| Workpackage | Covered by |
|---|---|
| WP1 — Data sovereignty infrastructure | `packages/pod-service`, `docs/solid-protocol.md` |
| WP2 — Multi-agent auction exchange | `packages/astra-auction`, `packages/exchange-service`, `docs/mams-astra.md`, `docs/auction-mechanics.md` |
| WP3 — Sell-side platform | `packages/insurer-dashboard` |
| WP4 — Integration & validation | `scripts/run-demo-auction.py`, this document |
