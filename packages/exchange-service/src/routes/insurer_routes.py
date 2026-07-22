"""Insurer registration, strategy configuration, and analytics.

Backs the sell-side SaaS dashboard (`insurer-dashboard`) and
`scripts/seed-insurers.sh`.
"""

from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from .. import db
from ..models.bid import BidRules
from ..services.astra_client import astra_client

router = APIRouter()


class RegisterInsurerRequest(BaseModel):
    id: str
    name: str
    astraInboxUrl: str
    astraStateUrl: str
    bidRules: Optional[dict[str, Any]] = None


@router.post("/register", status_code=201)
async def register_insurer(req: RegisterInsurerRequest) -> dict[str, Any]:
    await db.insert_insurer(req.id, req.name, req.astraInboxUrl, req.astraStateUrl)

    if req.bidRules is not None:
        rules = BidRules(
            insurerAgentId=req.id,
            updatedAt=datetime.now(timezone.utc).isoformat(),
            **{k: v for k, v in req.bidRules.items()},
        )
        await db.upsert_bid_rules(rules.model_dump())
        try:
            await astra_client.update_insurer_strategy(req.id, rules.model_dump(by_alias=True))
        except Exception:
            # ASTRA agent for this insurer doesn't exist yet — dynamic
            # BidderAgent spawning on registration is a TODO in
            # AuctioneerAgent.astra's +!start_server plan (see
            # packages/astra-auction/src/main/astra/AuctioneerAgent.astra).
            # The bid rules are safely persisted here regardless and will
            # push through once that spawn path exists.
            pass

    return {"id": req.id, "name": req.name, "registered": True}


@router.get("")
async def list_insurers() -> dict[str, Any]:
    rows = await db.list_insurers()
    insurers = []
    for row in rows:
        state: Optional[dict[str, Any]] = None
        try:
            state = await astra_client.get_insurer_state(row["id"])
        except Exception:
            state = None
        insurers.append(
            {
                "id": row["id"],
                "name": row["name"],
                "astraInboxUrl": row["astra_inbox_url"],
                "astraStateUrl": row["astra_state_url"],
                "registeredAt": row["registered_at"].isoformat(),
                "active": row["active"],
                "agentState": state,
            }
        )
    return {"insurers": insurers}


@router.get("/{insurer_id}/state")
async def get_insurer_state(insurer_id: str) -> dict[str, Any]:
    try:
        return await astra_client.get_insurer_state(insurer_id)
    except Exception as e:
        raise HTTPException(
            status_code=503, detail={"error": "Agent state unavailable", "code": "AGENT_UNAVAILABLE"}
        ) from e


@router.get("/{insurer_id}/strategy")
async def get_strategy(insurer_id: str) -> dict[str, Any]:
    row = await db.get_bid_rules(insurer_id)
    if row is None:
        raise HTTPException(status_code=404, detail={"error": "No strategy configured yet", "code": "STRATEGY_NOT_FOUND"})
    rules = BidRules(
        insurerAgentId=row["insurer_agent_id"],
        maxClaimsLast3Years=row["max_claims_last_3_years"],
        minNcbYears=row["min_ncb_years"],
        excludedAgeBands=list(row["excluded_age_bands"]),
        excludedPostcodeAreas=list(row["excluded_postcode_areas"]),
        maxVehicleValueBand=row["max_vehicle_value_band"],
        baseLeadPrice=float(row["base_lead_price"]),
        ncbMultiplier=float(row["ncb_multiplier"]),
        claimsPenalty=float(row["claims_penalty"]),
        aggressiveMode=row["aggressive_mode"],
        maxDailyBudget=float(row["max_daily_budget"]),
        maxBidsPerHour=row["max_bids_per_hour"],
        updatedAt=row["updated_at"].isoformat(),
    )
    return rules.model_dump(by_alias=True)


@router.put("/{insurer_id}/strategy", status_code=204)
async def update_strategy(insurer_id: str, rules: BidRules) -> None:
    if rules.insurer_agent_id != insurer_id:
        raise HTTPException(
            status_code=400,
            detail={"error": "insurerAgentId in body must match the URL", "code": "VALIDATION_ERROR"},
        )
    await db.upsert_bid_rules(rules.model_dump())
    await astra_client.update_insurer_strategy(insurer_id, rules.model_dump(by_alias=True))


@router.get("/{insurer_id}/analytics")
async def get_analytics(insurer_id: str) -> dict[str, Any]:
    return await db.get_insurer_analytics(insurer_id)


@router.get("/{insurer_id}/bids")
async def get_bid_history(insurer_id: str, limit: int = 50) -> dict[str, Any]:
    """Backs the sell-side dashboard's AuditLog page and AgentConfig's activity log."""
    rows = await db.list_bid_history(insurer_id, limit)
    return {
        "bids": [
            {
                "auctionId": r["auction_id"],
                "bidPrice": float(r["bid_price"]),
                "proposedPremium": float(r["proposed_premium"]),
                "valid": r["valid"],
                "won": r["won"],
                "createdAt": r["created_at"].isoformat(),
            }
            for r in rows
        ]
    }
