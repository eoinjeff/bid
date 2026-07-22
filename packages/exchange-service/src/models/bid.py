"""Mirrors `packages/shared/src/types/auction.types.ts` Bid and BidRules."""

from typing import Optional

from . import CamelModel
from .risk_vector import CoverType


class Bid(CamelModel):
    id: str
    auction_id: str
    insurer_agent_id: str
    bid_price: float
    proposed_premium: float
    cover_type: CoverType
    excess: float
    additional_benefits: Optional[list[str]] = None
    submitted_at: str
    valid: bool = True
    invalid_reason: Optional[str] = None


class BidRules(CamelModel):
    """Mirrors `packages/shared/src/types/insurer.types.ts` BidRules.

    Configured via the sell-side SaaS dashboard, persisted here, and pushed
    to the corresponding ASTRA BidderAgent's belief base via
    `AstraClient.update_insurer_strategy` (see services/astra_client.py).
    """

    insurer_agent_id: str
    max_claims_last_3_years: int
    min_ncb_years: int
    excluded_age_bands: list[str]
    excluded_postcode_areas: list[str]
    max_vehicle_value_band: str
    base_lead_price: float
    ncb_multiplier: float
    claims_penalty: float
    aggressive_mode: bool = False
    max_daily_budget: float
    max_bids_per_hour: int
    updated_at: str
