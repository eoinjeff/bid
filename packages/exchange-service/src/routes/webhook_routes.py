"""Inbound webhooks called by the ASTRA auction service.

These are the push counterparts to `astra_client.poll_result` — see that
module's docstring for why polling remains the TRL 5 fallback regardless of
whether these are reached. No auth is applied here (matching the
api-gateway rate-limit config, which explicitly exempts `/api/webhooks/*`)
since these are internal-network calls from `astra-auction`, not
user-facing.
"""

from typing import Any

from fastapi import APIRouter, Request

from .. import db
from ..routes.auction_routes import broadcast_global, broadcast_to_auction
from ..services import notification_service

router = APIRouter()


@router.post("/auction-complete", status_code=204)
async def auction_complete(request: Request) -> None:
    """Called by AuctionModule.close() (via AuctioneerAgent/ResultAgent, once
    implemented) with the full internal auction state once a round closes."""
    body: dict[str, Any] = await request.json()
    auction_id = body.get("auctionId")
    if not auction_id:
        return

    status = body.get("status", "closed")
    winner_id = body.get("winnerId")
    bids = body.get("bids", [])

    for bid in bids:
        await db.record_bid_history(
            auction_id=auction_id,
            insurer_agent_id=bid.get("insurerAgentId", "unknown"),
            bid_price=bid.get("bidPrice", 0),
            proposed_premium=bid.get("proposedPremium", 0),
            valid=bid.get("valid", True),
            won=bid.get("insurerAgentId") == winner_id,
        )

    await db.update_auction_status(auction_id, status, winner_id, None)

    auction_row = await db.get_auction(auction_id)
    if auction_row is not None:
        await notification_service.notify_auction_complete(auction_row["user_id"], auction_id, len(bids))

    await broadcast_to_auction(auction_id, {"event": "auction_complete", "auctionId": auction_id, "status": status})
    await broadcast_global({"event": "auction_closed", "auctionId": auction_id, "status": status, "winnerId": winner_id})


@router.post("/bid-received", status_code=204)
async def bid_received(request: Request) -> None:
    """Called by AuctionModule.recordBid() for every valid bid, while the auction is still open."""
    body: dict[str, Any] = await request.json()
    auction_id = body.get("auctionId")
    if not auction_id:
        return

    event = {
        "event": "bid_received",
        "auctionId": auction_id,
        "insurerAgentId": body.get("insurerAgentId"),
        "bidPrice": body.get("bidPrice"),
        "proposedPremium": body.get("proposedPremium"),
    }
    await broadcast_to_auction(auction_id, event)
    await broadcast_global(event)
