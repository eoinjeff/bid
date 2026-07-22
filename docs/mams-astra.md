# MAMS + ASTRA: The Multi-Agent Auction Engine

This document is the platform-level explanation of *why* the auction
engine is built the way it is. For the package-level developer guide (how
to run it, how to add an insurer agent, curl examples), see
`packages/astra-auction/README.md`.

## What MAMS is

**MAMS (Multi-Agent MicroServices)** is an architectural pattern published
by the DataVault founder: Collier, O'Neill et al., *"Beyond a One-Off
Agreement: Multi-Agent MicroServices"*, WWW '19 companion volume. The core
idea: a multi-agent system's internal complexity (agents, beliefs, FIPA-ACL
message passing) stays entirely inside the MAS process, while each agent's
externally-relevant state and inbox are exposed uniformly as REST
resources. The rest of a normal microservices architecture — API gateways,
databases, frontends — never needs to know agents are involved at all; it
just calls HTTP endpoints.

This is exactly the shape of `packages/astra-auction`:
`exchange-service` POSTs an RFQ to `/auctioneer/inbox` and polls
`/auctions/:id`. It does not know, and does not need to know, that behind
those two endpoints is an AuctioneerAgent broadcasting FIPA-ACL `cfp`
messages to a population of independent BidderAgents.

## What ASTRA is

**ASTRA** is an Agent-Oriented Programming (AOP) language developed at
University College Dublin, in the AgentSpeak(L)/Jason BDI tradition
(reference: guide.astralanguage.com). Agents written in ASTRA are **BDI**
(Belief-Desire-Intention) agents:

- **Beliefs** — facts the agent currently holds (e.g. a BidderAgent's
  `bid_rules(...)`, `budget_remaining(...)`) — persistent, mutable state,
  not request-scoped.
- **Desires** — goals the agent wants to achieve (e.g.
  `!evaluate_rfq(RfqId, RiskVector)`).
- **Intentions** — the plans currently executing to pursue a desire,
  triggered reactively by belief changes or incoming events/messages.

Agents communicate via **FIPA-ACL** (Foundation for Intelligent Physical
Agents — Agent Communication Language), a standardised performative
protocol: `cfp` (call-for-proposals), `propose`, `accept-proposal`,
`reject-proposal`, `inform`. See `docs/auction-mechanics.md` and
`packages/astra-auction/README.md` for the full message sequence in a
DataVault auction round.

## Why ASTRA over LangGraph

This is worth being explicit about, since "multi-agent" gets used loosely
in LLM tooling right now:

**LangGraph** is a workflow-graph library for orchestrating LLM calls —
nodes and edges define a (typically single, developer-authored) pipeline
that an LLM's output routes through. It's a good fit for "here is a
sequence of steps an LLM should take," even a branching one.

**ASTRA/BDI agents** are a different paradigm entirely: each agent is an
independent, long-lived process with its own persistent beliefs and its
own goals, reasoning autonomously about *whether* and *how* to act on an
event, and communicating with peers via a standardised protocol rather
than being wired together by a central graph definition. An insurer's
bidding logic is genuinely this shape — it's not a step in DataVault's
pipeline, it's another party's autonomous decision, made with information
DataVault doesn't have full visibility into (their budget, their internal
risk appetite, their competitive strategy), reacting to an event DataVault
publishes. Modelling that as a graph node would either flatten away the
autonomy (making it "DataVault's logic wearing an insurer's name") or
require re-inventing agent communication semantics that FIPA-ACL and BDI
architectures already standardise.

Concretely, in this codebase: no LLM is involved in `BidderAgent.astra`'s
future implementation at all — the "agent" here means agent in the
classical multi-agent-systems sense (Rao & Georgeff, Wooldridge), not an
LLM wrapped in a loop.

## The MAMS pattern in DataVault, concretely

| ASTRA agent | REST surface (via `HttpModule`) | Consumed by |
|---|---|---|
| AuctioneerAgent | `POST /auctioneer/inbox`, `GET /auctioneer/state`, `GET /auctions/:id` | exchange-service |
| BidderAgent (one per insurer) | `POST /bidders/:id/inbox`, `GET /bidders/:id/state`, `PUT /bidders/:id/strategy` | exchange-service (strategy pushes), insurer-dashboard (state reads) |
| FraudAgent | `GET /fraud/flags` | (not yet wired to a consumer — see `docs/trl-roadmap.md`) |
| ResultAgent | `GET /results/:auction_id` (folded into `AuctionResource`'s `GET /auctions/:id` at TRL 5 — see that class's Javadoc) | exchange-service |

## Extending the system

- **Adding a new insurer agent**: see "Adding a new insurer agent" in
  `packages/astra-auction/README.md`.
- **Adding a new auction protocol** (e.g. second-price, continuous
  bidding): the mechanism lives in `AuctionModule.close`/`rankBids`
  (Java) plus the corresponding BDI reasoning in `BidderAgent.astra`'s
  `+!evaluate_rfq` plan — see `docs/auction-mechanics.md`'s "Auction
  model" section for the two alternatives already considered.
- **Adding a new agent capability** (e.g. a new belief BidderAgent reasons
  over): add the belief declaration and any new plan to the relevant
  `.astra` file, and if it needs new Java-side data, add an action to
  `AuctionModule.java` (or a new module) following the existing
  `ASTRAModule` action/event pattern documented in `HttpModule.java`'s
  Javadoc.

## Research provenance

- Collier, O'Neill et al., *"Beyond a One-Off Agreement: Multi-Agent
  MicroServices"*, WWW '19 companion volume — the MAMS pattern.
- guide.astralanguage.com — ASTRA language reference (UCD Agent-Oriented
  Software Group).
- Rao & Georgeff, *"BDI Agents: From Theory to Practice"*, ICMAS '95 —
  foundational BDI architecture.
- Bordini, Hübner, Wooldridge, *"Programming Multi-Agent Systems in
  AgentSpeak using Jason"* — the AgentSpeak(L) tradition ASTRA extends.
- FIPA (Foundation for Intelligent Physical Agents), *FIPA ACL Message
  Structure Specification* — the communication-language standard ASTRA
  agents in this system speak.
