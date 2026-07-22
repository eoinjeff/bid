"""Postgres access layer.

ASTRA (`astra-auction`) is the live auction engine and the source of truth
while an auction is in flight — this database is the exchange-service's
own durable record of insurer registrations, bid strategies, and auction
history, used for the endpoints ASTRA has no reason to serve itself
(user-scoped auction listing, insurer analytics). `webhook_routes.py`
and `auction_routes.py` are what keep it in sync with ASTRA's state.
"""

from datetime import datetime
from typing import Any, Optional

import asyncpg

from .config import settings

_pool: Optional[asyncpg.Pool] = None

_SCHEMA = """
CREATE TABLE IF NOT EXISTS insurers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    astra_inbox_url TEXT NOT NULL,
    astra_state_url TEXT NOT NULL,
    registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS bid_rules (
    insurer_agent_id TEXT PRIMARY KEY REFERENCES insurers(id) ON DELETE CASCADE,
    max_claims_last_3_years INTEGER NOT NULL,
    min_ncb_years INTEGER NOT NULL,
    excluded_age_bands TEXT[] NOT NULL DEFAULT '{}',
    excluded_postcode_areas TEXT[] NOT NULL DEFAULT '{}',
    max_vehicle_value_band TEXT NOT NULL,
    base_lead_price NUMERIC NOT NULL,
    ncb_multiplier NUMERIC NOT NULL,
    claims_penalty NUMERIC NOT NULL,
    aggressive_mode BOOLEAN NOT NULL DEFAULT false,
    max_daily_budget NUMERIC NOT NULL,
    max_bids_per_hour INTEGER NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auctions (
    auction_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    rfq_id TEXT NOT NULL,
    status TEXT NOT NULL,
    winner_id TEXT,
    consent_token TEXT NOT NULL,
    granted_fields TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_auctions_user_id ON auctions(user_id);

CREATE TABLE IF NOT EXISTS bid_history (
    id SERIAL PRIMARY KEY,
    auction_id TEXT NOT NULL,
    insurer_agent_id TEXT NOT NULL,
    bid_price NUMERIC NOT NULL,
    proposed_premium NUMERIC NOT NULL,
    valid BOOLEAN NOT NULL DEFAULT true,
    won BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bid_history_insurer ON bid_history(insurer_agent_id);
"""


async def init_db() -> None:
    global _pool
    _pool = await asyncpg.create_pool(settings.database_url)
    async with _pool.acquire() as conn:
        await conn.execute(_SCHEMA)


async def close_db() -> None:
    if _pool is not None:
        await _pool.close()


def pool() -> asyncpg.Pool:
    if _pool is None:
        raise RuntimeError("Database pool not initialised — was init_db() called at startup?")
    return _pool


# --- Insurers --------------------------------------------------------------


async def insert_insurer(id_: str, name: str, astra_inbox_url: str, astra_state_url: str) -> None:
    await pool().execute(
        """
        INSERT INTO insurers (id, name, astra_inbox_url, astra_state_url)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (id) DO UPDATE SET name = $2, astra_inbox_url = $3, astra_state_url = $4, active = true
        """,
        id_,
        name,
        astra_inbox_url,
        astra_state_url,
    )


async def list_insurers() -> list[asyncpg.Record]:
    return await pool().fetch("SELECT * FROM insurers ORDER BY registered_at")


async def get_insurer(id_: str) -> Optional[asyncpg.Record]:
    return await pool().fetchrow("SELECT * FROM insurers WHERE id = $1", id_)


# --- Bid rules --------------------------------------------------------------


async def upsert_bid_rules(rules: dict[str, Any]) -> None:
    await pool().execute(
        """
        INSERT INTO bid_rules (
            insurer_agent_id, max_claims_last_3_years, min_ncb_years, excluded_age_bands,
            excluded_postcode_areas, max_vehicle_value_band, base_lead_price, ncb_multiplier,
            claims_penalty, aggressive_mode, max_daily_budget, max_bids_per_hour, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now())
        ON CONFLICT (insurer_agent_id) DO UPDATE SET
            max_claims_last_3_years = $2, min_ncb_years = $3, excluded_age_bands = $4,
            excluded_postcode_areas = $5, max_vehicle_value_band = $6, base_lead_price = $7,
            ncb_multiplier = $8, claims_penalty = $9, aggressive_mode = $10,
            max_daily_budget = $11, max_bids_per_hour = $12, updated_at = now()
        """,
        rules["insurer_agent_id"],
        rules["max_claims_last_3_years"],
        rules["min_ncb_years"],
        rules["excluded_age_bands"],
        rules["excluded_postcode_areas"],
        rules["max_vehicle_value_band"],
        rules["base_lead_price"],
        rules["ncb_multiplier"],
        rules["claims_penalty"],
        rules["aggressive_mode"],
        rules["max_daily_budget"],
        rules["max_bids_per_hour"],
    )


async def get_bid_rules(insurer_agent_id: str) -> Optional[asyncpg.Record]:
    return await pool().fetchrow("SELECT * FROM bid_rules WHERE insurer_agent_id = $1", insurer_agent_id)


# --- Auctions ----------------------------------------------------------------


async def record_auction(
    auction_id: str, user_id: str, rfq_id: str, status: str, consent_token: str, granted_fields: list[str]
) -> None:
    await pool().execute(
        """
        INSERT INTO auctions (auction_id, user_id, rfq_id, status, consent_token, granted_fields)
        VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING
        """,
        auction_id,
        user_id,
        rfq_id,
        status,
        consent_token,
        granted_fields,
    )


async def get_auction(auction_id: str) -> Optional[asyncpg.Record]:
    return await pool().fetchrow("SELECT * FROM auctions WHERE auction_id = $1", auction_id)


async def update_auction_status(auction_id: str, status: str, winner_id: Optional[str], closed_at: Optional[datetime]) -> None:
    await pool().execute(
        "UPDATE auctions SET status = $2, winner_id = $3, closed_at = $4 WHERE auction_id = $1",
        auction_id,
        status,
        winner_id,
        closed_at,
    )


async def list_auctions_for_user(user_id: str, limit: int, offset: int) -> list[asyncpg.Record]:
    return await pool().fetch(
        "SELECT * FROM auctions WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3",
        user_id,
        limit,
        offset,
    )


# --- Bid history / analytics --------------------------------------------------


async def record_bid_history(auction_id: str, insurer_agent_id: str, bid_price: float, proposed_premium: float, valid: bool, won: bool) -> None:
    await pool().execute(
        """
        INSERT INTO bid_history (auction_id, insurer_agent_id, bid_price, proposed_premium, valid, won)
        VALUES ($1,$2,$3,$4,$5,$6)
        """,
        auction_id,
        insurer_agent_id,
        bid_price,
        proposed_premium,
        valid,
        won,
    )


async def list_bid_history(insurer_agent_id: str, limit: int = 50) -> list[asyncpg.Record]:
    return await pool().fetch(
        "SELECT * FROM bid_history WHERE insurer_agent_id = $1 ORDER BY created_at DESC LIMIT $2",
        insurer_agent_id,
        limit,
    )


async def get_insurer_analytics(insurer_agent_id: str) -> dict[str, Any]:
    row = await pool().fetchrow(
        """
        SELECT
            count(*) AS bids_placed,
            count(*) FILTER (WHERE won) AS wins,
            coalesce(avg(bid_price), 0) AS avg_lead_cost
        FROM bid_history
        WHERE insurer_agent_id = $1
        """,
        insurer_agent_id,
    )
    bids_placed = row["bids_placed"] or 0
    wins = row["wins"] or 0
    return {
        "insurerAgentId": insurer_agent_id,
        "bidsPlaced": bids_placed,
        "wins": wins,
        "winRate": (wins / bids_placed) if bids_placed else 0.0,
        "avgLeadCost": float(row["avg_lead_cost"] or 0),
    }
