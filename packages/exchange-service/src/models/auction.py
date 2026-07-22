"""Mirrors `packages/shared/src/types/auction.types.ts` AuctionResult/FraudSignal.

The wire shape here is what `astra-auction`'s `AuctionResource.java`
produces for `GET /auctions/:id` — a flat structure, not nested under a
`result` key. See that file's Javadoc for why.
"""

from typing import Literal, Optional

from . import CamelModel
from .bid import Bid

AuctionStatus = Literal["pending", "open", "closing", "closed", "cancelled"]


class FraudSignal(CamelModel):
    type: Literal["shill_bid", "collusion_pattern", "anomalous_price", "timing_anomaly"]
    severity: Literal["low", "medium", "high"]
    detail: str
    flagged_at: str


class AuctionResult(CamelModel):
    auction_id: str
    rfq_id: str
    status: AuctionStatus
    bids_received: int
    ranked_bids: list[Bid] = []
    winner_id: Optional[str] = None
    winning_bid: Optional[Bid] = None
    fraud_flags: list[FraudSignal] = []
    closed_at: Optional[str] = None
