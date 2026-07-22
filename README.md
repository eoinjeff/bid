# DataVault

Personal data infrastructure and insurance auction exchange, built on three
interlocking layers:

1. **Pod Infrastructure** — Solid Protocol personal data pods (WebID + WebOIDC + ACL consent)
2. **Auction Exchange** — a real-time multi-agent insurance lead marketplace
3. **Sell-Side SaaS** — insurer-facing bid management and analytics

This is a **TRL 5 prototype**: everything except the ASTRA multi-agent
auction engine is fully implemented and runnable. See "Status" below before
running anything.

## Status

| Component | Status |
|---|---|
| `packages/shared` | Complete |
| `packages/pod-service` | Complete |
| `packages/exchange-service` | Complete |
| `packages/api-gateway` | Complete |
| `packages/consumer-app` | Complete |
| `packages/insurer-dashboard` | Complete |
| `packages/astra-auction` | Structural scaffold — `.astra` BDI agent programs are documented stubs (core research IP); requires the real `astra-core` dependency to compile. **See `packages/astra-auction/README.md` before anything else.** |

Because the ASTRA auction engine doesn't produce bids yet, `scripts/run-demo-auction.py`
will complete pod creation, data write, and consent-grant steps, then time
out waiting for an auction result — that's expected at this stage, not a
bug. See `docs/trl-roadmap.md`.

## Architecture

See `docs/architecture.md` for the full system diagram and rationale.
Quick summary:

```
consumer-app / insurer-dashboard
            │
       api-gateway (auth, rate limiting, proxying)
            │
   ┌────────┴────────┐
pod-service      exchange-service ──HTTP──> astra-auction (MAMS/ASTRA agents)
   │                    │
   CSS               postgres, redis
```

## Running locally

```bash
cp .env.example .env   # fill in JWT_SECRET and DB_PASSWORD
docker compose up css pod-service exchange-service api-gateway redis postgres insurer-dashboard
# astra-auction will fail to build until astra-core is available — see its README.

npm install
npm run build   # builds packages/shared, which everything else depends on

./scripts/setup.sh
./scripts/seed-insurers.sh
python3 scripts/run-demo-auction.py
```

## Documentation

- `docs/architecture.md` — full system diagram and technology rationale
- `docs/solid-protocol.md` — Solid Protocol, pod structure, WebID/WebOIDC, WAC vs ACP
- `docs/auction-mechanics.md` — auction models, bid validation, fraud signals, risk vector rationale
- `docs/mams-astra.md` — the MAMS pattern and ASTRA agent programming guide
- `docs/api-reference.md` — REST API reference across all services
- `docs/trl-roadmap.md` — TRL assessment and roadmap
- `packages/astra-auction/README.md` — ASTRA-specific developer guide (read this first)
