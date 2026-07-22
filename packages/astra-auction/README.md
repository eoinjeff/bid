# DataVault MAMS Auction Service

Multi-Agent MicroService (MAMS) auction engine, implemented as a genuine
BDI multi-agent system in **ASTRA**, an Agent-Oriented Programming language
developed at University College Dublin. This document is the developer
guide for this package: what's real, what's a stub, and how to run and
extend it.

## Status of this scaffold

| Layer | Status |
|---|---|
| Maven project layout, `pom.xml` | Complete |
| Java modules (`HttpModule`, `AuctionModule`, `FipaAclModule`) | Fully implemented |
| Java REST resources (`InboxResource`, `AuctionResource`, `StateResource`, `StrategyResource`) | Fully implemented |
| `.astra` agent programs (`AuctioneerAgent`, `BidderAgent`, `FraudAgent`, `ResultAgent`) | **Documented stubs — core research IP, for the founder to implement** |
| `mvn compile` | **Will not succeed yet** — see "Getting astra-core" below |

Everything in `modules/` and `resources/` compiles against an *assumed*
`astra-core` API (`ASTRAModule`, `AgentRuntime`, `AstraRuntime`) inferred
from the MAMS pattern description in Collier et al., WWW '19, and from
guide.astralanguage.com. That assumed API is called out at the top of
`HttpModule.java`'s Javadoc and should be reconciled against the real
library once available — the Netty4 server logic, auction state machine,
and FIPA-ACL/JSON bridging underneath it do not depend on that
reconciliation and should not need to change.

## What ASTRA is, and why it was chosen

ASTRA agents are BDI (Belief-Desire-Intention) agents in the
AgentSpeak(L)/Jason tradition: persistent **beliefs** (facts an agent
holds), **desires** (goals to pursue), and **intentions** (reactive plans,
triggered by belief/event changes, currently being executed). This is a
genuine multi-agent system, not a workflow graph — see
`docs/mams-astra.md` at the repo root for the full "why ASTRA over
LangGraph" rationale. Agents communicate via FIPA-ACL, the standard
agent-communication-language performative protocol (`cfp`, `propose`,
`accept-proposal`, `reject-proposal`, `inform`).

The **MAMS** pattern (Collier, O'Neill et al., WWW '19 — the DataVault
founder's own prior publication) is what makes this usable from the rest
of a normal microservices stack: each agent's belief state and inbox are
exposed as REST resources, so Python/TypeScript services never need to
know they're talking to agents at all. That's exactly the division in this
package: `modules/` + `resources/` are the REST-facing MAMS layer;
`astra/*.astra` are the agents themselves.

## Getting astra-core

`com.astralanguage:astra-core` is not published to Maven Central — it's
UCD ASTRA-language research tooling. To make this module buildable:

1. Obtain the `astra-core` (and language toolchain, if compiling `.astra`
   files separately) artifact from the ASTRA research group / your private
   repository.
2. Either `mvn install:install-file` it into your local `~/.m2`, or add an
   internal Maven repository to `pom.xml`/`settings.xml` that serves it.
3. Reconcile the assumed API surface documented in `HttpModule.java`,
   `AuctionModule.java`, `FipaAclModule.java`, `StateResource.java`,
   `StrategyResource.java`, and `AuctionMain.java` against the real
   `ASTRAModule`/`AgentRuntime`/`AstraRuntime` classes — method names used
   here (`registerModule`, `launchAgent`, `fireEvent`, `getBeliefs`) are
   reasonable guesses, not guaranteed to match.

## Running locally

```bash
# once astra-core is resolvable:
mvn -B package
AUCTION_PORT=8080 \
EXCHANGE_CALLBACK_URL=http://localhost:8000/api/webhooks/auction-complete \
BID_CALLBACK_URL=http://localhost:8000/api/webhooks/bid-received \
REDIS_URL=redis://localhost:6379 \
mvn exec:java
```

Or via Docker (`docker compose up astra-auction` from the repo root —
expected to fail to build until `astra-core` is available, see the
Dockerfile's header comment).

## How agent beliefs map to REST state resources

- `GET /auctioneer/state` → `AuctioneerAgent`'s belief base, via
  `StateResource` → `AgentRuntime.getBeliefs("AuctioneerAgent")`.
- `GET /bidders/:id/state` → the corresponding `BidderAgent_<id>`'s belief
  base — this is what the sell-side dashboard's `AgentConfig.tsx` page
  polls for status/uptime/activity log.
- `PUT /bidders/:id/strategy` → fires `+!update_strategy(NewRules)` on the
  bidder agent, updating its `bid_rules/9` belief without a restart — the
  runtime reconfiguration path used by the dashboard's `BidStrategy.tsx`.
- `GET /auctions/:id` and `POST /auctioneer/inbox` are **not** agent belief
  reads — they're handled directly in Java by `AuctionResource` and
  `InboxResource` respectively, reading/writing `AuctionModule`'s own
  state, for latency and validation reasons documented in each class's
  Javadoc.

## Adding a new insurer agent

1. `exchange-service`'s `POST /api/insurers/register` (see
   `insurer_routes.py`) is the normal entry point — it stores the insurer
   in Postgres and should notify this service to spawn a `BidderAgent`.
2. On the ASTRA side, that spawn happens inside `AuctioneerAgent.astra`'s
   `+!start_server` plan (for startup-time registration) or a future
   `+insurer_registered(...)` plan (for live registration) — see the
   `// TODO(founder)` markers in `AuctioneerAgent.astra`.
3. Once spawned, register the new agent as `registered_bidder(Id,
   InboxUrl)` where `InboxUrl` follows the convention
   `http://localhost:<AUCTION_PORT>/bidders/<id>/inbox` (see
   `InboxResource.register` for how the auctioneer constructs these URLs
   from `eligible_insurer_ids`).
4. Add the new agent id to `FipaAclModule`'s `localAgents` map in
   `AuctionMain.java` so in-JVM FIPA delivery (vs. HTTP loopback) is used
   where applicable.

## Testing an auction end-to-end with curl

Once `.astra` plans are implemented and the service is running:

```bash
# 1. Register a couple of mock insurers (see scripts/seed-insurers.sh at repo root)

# 2. Submit an RFQ directly to the auctioneer inbox
curl -X POST http://localhost:8080/auctioneer/inbox \
  -H "Content-Type: application/json" \
  -d '{
    "rfq_id": "rfq-demo-1",
    "risk_vector": { "vehicleAgeYears": 3, "vehicleValueBand": "20k-30k", "primaryDriverAgeBand": "36-50", "ncbYears": 7, "claimsLast3Years": 0, "penaltyPoints": 0, "postcodeArea": "D04", "namedDriverCount": 0, "parkingType": "driveway", "coverTypeRequested": "comprehensive", "fuelType": "hybrid", "vehicleCategory": "saloon", "annualMileageBand": "10k-15k" },
    "eligible_insurer_ids": ["axa-ie-mock", "aviva-ie-mock"],
    "bid_window_seconds": 30
  }'
# -> { "auctionId": "..." }

# 3. Poll for the result
curl http://localhost:8080/auctions/<auctionId>
```

Until the `.astra` bidder logic exists, step 3 will show `status: "open"`
forever (no bidder ever proposes) — that's expected, see
`docs/trl-roadmap.md` at the repo root. `MockBidderTest.java` exercises the
same REST path with a simulated bidder standing in for the real agent.

## FIPA-ACL message flow for a complete auction round

```
exchange-service                AuctioneerAgent            BidderAgent(s)           FraudAgent      ResultAgent
       |  POST /auctioneer/inbox      |                            |                     |               |
       |------------------------------>|                            |                     |               |
       |                               |--- cfp (broadcast RFQ) --->|                     |               |
       |                               |                            |                     |               |
       |                               |<---- propose (bid) --------|                     |               |
       |                               |---- bid_received event -------------------------->|               |
       |                               |  (bid window elapses)     |                     |               |
       |                               |--- auction.close ----------------------------------------------->|
       |                               |                            |                     |  rank_bids    |
       |                               |<--- accept-proposal (winner) / reject-proposal (others) ---------|
       |  POST /webhooks/auction-complete (or exchange polls GET /auctions/:id)            |  notify_exchange
       |<-------------------------------------------------------------------------------------------------|
```

## Research provenance

- MAMS pattern: Collier, O'Neill et al., *"Beyond a One-Off Agreement:
  Multi-Agent MicroServices"*, WWW '19 companion volume.
- ASTRA language: guide.astralanguage.com (UCD Agent-Oriented Software
  Group).
- BDI architecture background: Rao & Georgeff, *"BDI Agents: From Theory
  to Practice"*, ICMAS '95; Bordini et al., *"Programming Multi-Agent
  Systems in AgentSpeak using Jason"*.
