# API Reference

All client traffic goes through **api-gateway** (`http://localhost:4000`),
which proxies to pod-service and exchange-service. Direct service ports
(pod-service `:3001`, exchange-service `:8000`, astra-auction `:8080`) are
for internal/dev use only.

Every error response uses the shape `{ error: string, code: string,
details?: object }`.

## Auth

Most routes require `Authorization: Bearer <token>`. At TRL 5, tokens are
minted directly (no full Solid-OIDC UI yet — see `docs/trl-roadmap.md`):

```
POST /api/users/login
Body: { "userId": string, "webId"?: string }
-> { "token": string }
```

Exceptions that are deliberately **unauthenticated**:
- `POST /api/pods` — self-service pod signup (a new user has no token yet)
- `GET /api/identity/:userId/webid` — WebID documents must be publicly dereferenceable per the Solid spec
- `POST /api/webhooks/*` — internal calls from astra-auction, not user-facing

## Pods & Identity (`pod-service`, proxied under `/api/pods`, `/api/identity`)

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/pods` | none | `{ userId, email, displayName }` -> `PodConfig`, 201 |
| GET | `/api/pods/:userId` | required | pod metadata |
| GET | `/api/pods/:userId/data/*` | required | consent-gated read of a pod resource |
| PUT | `/api/pods/:userId/data/*` | required | consent-gated write; `insurance/vehicle`, `insurance/drivers`, `insurance/claims` are schema-validated |
| DELETE | `/api/pods/:userId/data/*` | required, owner-only | deletes a single resource |
| DELETE | `/api/pods/:userId` | required | **501** — GDPR full-account erasure, not implemented at TRL 5 |
| GET | `/api/identity/:userId/webid` | none | Turtle WebID document |

## Consent (`pod-service`, proxied under `/api/consent`)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/consent/grant` | `{ userId, grantedTo, grantedFields[], modes[], validForHours, purpose }` -> `ConsentGrant`, 201 |
| DELETE | `/api/consent/:tokenId` | revoke; 204 |
| GET | `/api/consent/:userId/active` | `{ grants: ConsentGrant[] }` |
| GET | `/api/consent/:userId/log` | `?limit&offset` -> `{ events: ConsentEvent[], total }` |

## Auctions (`exchange-service`, proxied under `/api/auctions`)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/auctions/initiate` | `{ userId, consentToken, consentedFields[], coverTypeRequested }` -> `{ auctionId, riskVectorSummary }`, 202 |
| GET | `/api/auctions/:id` | -> `AuctionResult` |
| POST | `/api/auctions/:id/select` | `{ winnerId }` -> 204; releases a data-access token to the winner and writes the quote to the pod |
| GET | `/api/auctions/user/:userId` | `?limit&offset` -> `{ auctions: [...] }` |
| WS | `/api/auctions/:id/stream` | live updates for one auction (consumer app) |
| WS | `/api/auctions/stream` | market-wide bid feed (insurer dashboard) |

## Insurers (`exchange-service`, proxied under `/api/insurers`)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/insurers/register` | `{ id, name, astraInboxUrl, astraStateUrl, bidRules? }` -> 201 |
| GET | `/api/insurers` | list with live ASTRA agent state where available |
| GET | `/api/insurers/:id/state` | proxies ASTRA `GET /bidders/:id/state` |
| GET | `/api/insurers/:id/strategy` | current `BidRules` from Postgres |
| PUT | `/api/insurers/:id/strategy` | `BidRules` -> 204; persists and pushes to the ASTRA agent |
| GET | `/api/insurers/:id/analytics` | win rate, bids placed, avg lead cost |
| GET | `/api/insurers/:id/bids` | recent bid history rows |

## Webhooks (`exchange-service`, proxied under `/api/webhooks`, no auth)

| Method | Path | Called by |
|---|---|---|
| POST | `/api/webhooks/auction-complete` | astra-auction, on auction close |
| POST | `/api/webhooks/bid-received` | astra-auction, per valid bid |

## Payments (`exchange-service`)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/payments/lead-fee` | **501** — Stripe lead-fee billing, not implemented at TRL 5 |

## astra-auction (internal only — not proxied by api-gateway)

See `packages/astra-auction/README.md` for the full REST surface
(`/auctioneer/inbox`, `/auctions/:id`, `/auctioneer/state`,
`/bidders/:id/state`, `/bidders/:id/strategy`) and its FIPA-ACL message
flow.
