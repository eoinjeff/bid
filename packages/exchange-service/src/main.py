"""DataVault exchange-service — FastAPI entry point.

Thin orchestration layer: pod reads, the PII firewall, and the ASTRA HTTP
client live in `services/`; this module only wires routers and lifecycle.
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from . import db
from .config import settings
from .routes import auction_routes, insurer_routes, webhook_routes


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await db.init_db()
    yield
    await db.close_db()


app = FastAPI(title="DataVault Exchange Service", version="0.1.0", lifespan=lifespan)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=500, content={"error": str(exc), "code": "INTERNAL_ERROR"})


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "exchange-service", "env": settings.env}


@app.post("/api/payments/lead-fee", status_code=501)
async def lead_fee_payment() -> dict[str, object]:
    """Stripe lead-fee billing. Not implemented at TRL 5 — see 'WHAT NOT TO
    BUILD YET' in the build spec. Once implemented: charge the winning
    insurer their `bidPrice` via Stripe Connect once a quote is selected
    (see `routes/auction_routes.py`'s `select_quote`), and record the
    charge against `db.bid_history` for reconciliation."""
    return {
        "error": "Lead-fee payment processing is not implemented at TRL 5",
        "code": "NOT_IMPLEMENTED",
        "details": {"todo": "Integrate Stripe Connect; charge winning insurer's bidPrice on quote selection."},
    }


app.include_router(auction_routes.router, prefix="/api/auctions", tags=["auctions"])
app.include_router(insurer_routes.router, prefix="/api/insurers", tags=["insurers"])
app.include_router(webhook_routes.router, prefix="/api/webhooks", tags=["webhooks"])
