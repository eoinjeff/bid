"""Auction lifecycle routes: initiate, poll, select a winner, stream events.

This router contains no auction *intelligence* — it orchestrates pod reads,
the PII firewall (`rfq_builder`), and calls out to ASTRA. See
`packages/astra-auction/README.md` for where the actual bidding logic
lives (currently a documented stub).
"""

import asyncio
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel

from .. import db
from ..models.rfq import RFQ
from ..services import notification_service, pod_client, rfq_builder, token_service
from ..services.astra_client import astra_client

router = APIRouter()

# auction_id -> set of connected websockets. Populated by the
# per-auction /{auction_id}/stream endpoint, drained by webhook_routes.py's
# handlers so a bid event fans out to any open consumer-app connection
# watching that specific auction.
active_connections: dict[str, set[WebSocket]] = {}

# Every websocket connected to the dashboard-wide /stream endpoint below —
# used by the insurer dashboard's `useAuctionFeed` hook, which has no
# single auction_id to scope to (it watches the whole market).
global_connections: set[WebSocket] = set()


class InitiateAuctionRequest(BaseModel):
    userId: str
    consentToken: str
    consentedFields: list[str]
    coverTypeRequested: str = "comprehensive"


class SelectQuoteRequest(BaseModel):
    winnerId: str


@router.websocket("/stream")
async def stream_market(websocket: WebSocket) -> None:
    """Dashboard-wide event feed for `insurer-dashboard`'s `useAuctionFeed` hook.

    Unlike `/{auction_id}/stream`, this has no single auction to poll —
    it is purely push-driven, fed by `webhook_routes.py` calling
    `broadcast_global` for every `bid_received`/`auction_complete` event
    across the whole market. If nothing is happening, this connection is
    simply idle (no polling loop needed).
    """
    await websocket.accept()
    global_connections.add(websocket)
    try:
        while True:
            # Keep the connection alive; all actual data is pushed via
            # broadcast_global from webhook_routes.py, not read here.
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        global_connections.discard(websocket)


@router.post("/initiate", status_code=202)
async def initiate_auction(req: InitiateAuctionRequest) -> dict[str, Any]:
    pod_data = await pod_client.fetch_insurance_profile(req.userId)
    pod_data["coverTypeRequested"] = req.coverTypeRequested

    try:
        risk_vector = rfq_builder.build_risk_vector(pod_data)
    except ValueError as e:
        raise HTTPException(status_code=422, detail={"error": str(e), "code": "INCOMPLETE_PROFILE"}) from e

    insurers = await db.list_insurers()
    eligible_insurer_ids = [row["id"] for row in insurers if row["active"]]

    now = datetime.now(timezone.utc)
    rfq = RFQ(
        id=str(uuid.uuid4()),
        risk_vector=risk_vector,
        consent_token=req.consentToken,
        eligible_insurer_ids=eligible_insurer_ids,
        bid_window_seconds=30,
        created_at=now.isoformat(),
        expires_at=(now + timedelta(minutes=5)).isoformat(),
    )

    auction_id = await astra_client.submit_rfq(rfq)
    await db.record_auction(auction_id, req.userId, rfq.id, "open", req.consentToken, req.consentedFields)

    return {
        "auctionId": auction_id,
        "riskVectorSummary": risk_vector.model_dump(by_alias=True),
    }


@router.get("/{auction_id}")
async def get_auction(auction_id: str) -> dict[str, Any]:
    result = await astra_client.get_auction_state(auction_id)
    return result.model_dump(by_alias=True)


@router.post("/{auction_id}/select", status_code=204)
async def select_quote(auction_id: str, req: SelectQuoteRequest) -> None:
    auction_row = await db.get_auction(auction_id)
    if auction_row is None:
        raise HTTPException(status_code=404, detail={"error": "Auction not found", "code": "AUCTION_NOT_FOUND"})

    result = await astra_client.get_auction_state(auction_id)
    if result.status != "closed":
        raise HTTPException(
            status_code=409, detail={"error": "Auction has not closed yet", "code": "AUCTION_NOT_CLOSED"}
        )

    granted_fields = list(auction_row["granted_fields"])
    await token_service.release_winner_token(auction_row["user_id"], req.winnerId, granted_fields)

    winning_bid = next((b for b in result.ranked_bids if b.insurer_agent_id == req.winnerId), result.winning_bid)
    if winning_bid is not None:
        await pod_client.write_resource(
            auction_row["user_id"],
            "insurance/quotes",
            {
                "auctionId": auction_id,
                "insurerAgentId": winning_bid.insurer_agent_id,
                "proposedPremium": winning_bid.proposed_premium,
                "coverType": winning_bid.cover_type,
                "excess": winning_bid.excess,
                "selectedAt": datetime.now(timezone.utc).isoformat(),
            },
        )

    await db.update_auction_status(auction_id, "closed", req.winnerId, datetime.now(timezone.utc))
    await notification_service.notify_quote_selected(auction_row["user_id"], auction_id, req.winnerId)


@router.get("/user/{user_id}")
async def list_user_auctions(user_id: str, limit: int = 20, offset: int = 0) -> dict[str, Any]:
    rows = await db.list_auctions_for_user(user_id, limit, offset)
    return {
        "auctions": [
            {
                "auctionId": r["auction_id"],
                "rfqId": r["rfq_id"],
                "status": r["status"],
                "winnerId": r["winner_id"],
                "createdAt": r["created_at"].isoformat(),
                "closedAt": r["closed_at"].isoformat() if r["closed_at"] else None,
            }
            for r in rows
        ]
    }


@router.websocket("/{auction_id}/stream")
async def stream_auction(websocket: WebSocket, auction_id: str) -> None:
    """Streams ASTRA auction events to the client in near-real-time.

    TRL 5 implementation: polls ASTRA state every 2s and pushes diffs —
    upgrading to a pure webhook-driven push (via webhook_routes.py's
    bid-received handler waking this connection immediately) is TRL 6.
    Both paths funnel through `active_connections`, so the upgrade is
    additive, not a rewrite.
    """
    await websocket.accept()
    active_connections.setdefault(auction_id, set()).add(websocket)
    last_bids_received = -1

    try:
        while True:
            try:
                result = await astra_client.get_auction_state(auction_id)
            except Exception:
                await asyncio.sleep(2)
                continue

            if result.bids_received != last_bids_received:
                last_bids_received = result.bids_received
                await websocket.send_json(result.model_dump(by_alias=True))

            if result.status in ("closed", "cancelled"):
                break
            await asyncio.sleep(2)
    except WebSocketDisconnect:
        pass
    finally:
        active_connections.get(auction_id, set()).discard(websocket)


async def broadcast_to_auction(auction_id: str, message: dict[str, Any]) -> None:
    """Fan out a message to every websocket subscribed to `auction_id`. Called by webhook_routes.py."""
    for ws in list(active_connections.get(auction_id, set())):
        try:
            await ws.send_json(message)
        except Exception:
            active_connections.get(auction_id, set()).discard(ws)


async def broadcast_global(message: dict[str, Any]) -> None:
    """Fan out a message to every websocket connected to the dashboard-wide `/stream`. Called by webhook_routes.py."""
    for ws in list(global_connections):
        try:
            await ws.send_json(message)
        except Exception:
            global_connections.discard(ws)
