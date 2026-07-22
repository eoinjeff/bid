# Architecture

## System diagram

```mermaid
flowchart TB
    subgraph Clients
        CA[Consumer App<br/>Expo / React Native]
        ID[Insurer Dashboard<br/>React / Vite]
    end

    GW[API Gateway<br/>Node/Express<br/>auth, rate limiting, CORS, proxying]

    subgraph "Pod Infrastructure"
        PS[Pod Service<br/>Node/Express]
        CSS[(Community Solid Server)]
    end

    subgraph "Auction Exchange"
        EX[Exchange Service<br/>Python/FastAPI<br/>PII firewall + ASTRA client]
        PG[(PostgreSQL<br/>insurers, bid rules, bid history)]
    end

    subgraph "MAMS Auction Engine"
        ASTRA[astra-auction<br/>Java + ASTRA runtime]
        AA[AuctioneerAgent]
        BA[BidderAgent x N]
        FA[FraudAgent]
        RA[ResultAgent]
        ASTRA --- AA
        ASTRA --- BA
        ASTRA --- FA
        ASTRA --- RA
    end

    REDIS[(Redis<br/>consent TTLs, pod cache, ASTRA state)]

    CA --> GW
    ID --> GW
    GW --> PS
    GW --> EX
    PS --> CSS
    PS --> REDIS
    EX --> PS
    EX --> PG
    EX --> REDIS
    EX <--HTTP/REST--> ASTRA
    ASTRA --> REDIS
```

## Data flow narrative

1. A user creates a **Solid pod** via the consumer app -> api-gateway -> pod-service, which provisions storage on Community Solid Server and issues a WebID.
2. The user writes vehicle/driver/claims data directly into their pod (self-attested at TRL 5; eIDAS-verified claims are a documented future integration point).
3. The user **grants consent**: pod-service writes a time-limited WAC ACL to the relevant pod resources and records the grant in Redis (the enforced source of truth — CSS itself has no native time-limited ACLs).
4. The consumer app calls `POST /api/auctions/initiate` with that consent token. Exchange-service fetches the consented pod data, and `rfq_builder.py` — the **PII firewall** — strips every personally-identifying field down to an anonymised `RiskVector`.
5. Exchange-service POSTs the RFQ to the ASTRA auctioneer's REST inbox. From here, the auction is entirely **ASTRA's** responsibility: the AuctioneerAgent broadcasts the RFQ to registered BidderAgents via FIPA-ACL, BidderAgents reason over their belief-encoded pricing rules and (once implemented) propose bids, FraudAgent monitors for anomalies, and ResultAgent ranks the outcome.
6. Exchange-service polls (or, in the push path, receives a webhook from) ASTRA for the result, and once the user selects a quote, releases a fresh consent grant directly to the winning insurer and writes the accepted quote back into the user's pod.
7. Every grant, access, and revocation is appended to the user's `/consent-log/` — an append-only container on their own pod — so the full audit trail is user-owned, not just held in a DataVault database.

## Technology rationale

| Choice | Why |
|---|---|
| Solid Protocol / CSS | User-owned data with standard, interoperable access control (WebID + WAC) rather than a proprietary "connected accounts" model — the founder's data-sovereignty thesis depends on this being a real, portable pod, not a marketing term. |
| ASTRA (BDI multi-agent system) over LangGraph | Insurer bidding is genuinely multi-party, autonomous, and adversarial (see `docs/mams-astra.md`) — a workflow graph models a single orchestrated pipeline, not independent agents with their own persistent beliefs and goals reasoning over the same event. |
| MAMS pattern | Lets the ASTRA runtime stay a clean, swappable black box behind REST — nothing in Python or TypeScript needs to know agents exist underneath. |
| FastAPI (exchange-service) | Async-first, typed via Pydantic v2 — matches the "thin orchestration, no business logic duplication" role this service plays. |
| Express 5 (pod-service, api-gateway) | Minimal, well-understood, and pairs cleanly with `@inrupt/solid-client`-style LDP operations. |
| Redis | Shared across pod-service (consent TTLs), exchange-service (nothing durable — Postgres owns that), and astra-auction (auction state durability) — one dependency doing one job (fast, TTL-capable key-value) everywhere it's used. |
| PostgreSQL | Exchange-service's own durable record (insurer registry, bid strategies, bid history for analytics) — deliberately separate from ASTRA's in-memory+Redis auction state, since the two have different durability/consistency needs. |
| Netty4 (astra-auction's HttpModule) | Matches the MAMS paper's own reference implementation pattern: a non-blocking Java web server as a singleton ASTRA module, bridging Netty IO threads to the agent scheduler via a thread-safe queue. |
