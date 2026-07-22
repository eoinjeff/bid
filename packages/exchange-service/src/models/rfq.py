"""Mirrors `packages/shared/src/types/auction.types.ts` RFQ."""

from . import CamelModel
from .risk_vector import RiskVector


class RFQ(CamelModel):
    id: str
    risk_vector: RiskVector
    consent_token: str
    eligible_insurer_ids: list[str]
    bid_window_seconds: int = 30
    created_at: str
    expires_at: str
