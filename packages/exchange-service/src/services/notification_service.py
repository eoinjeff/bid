"""User-facing notifications (auction completion, quote selection, etc.).

Real push/SMS delivery is out of scope for TRL 5 (see "WHAT NOT TO BUILD
YET" in the build spec) — this logs a structured event instead, at the
exact call sites production notification delivery would need. Swapping in
a real provider later means implementing `_deliver` only; every call site
in this service already goes through this module.
"""

import logging
from typing import Any

logger = logging.getLogger("datavault.notifications")


async def notify_auction_complete(user_id: str, auction_id: str, bids_received: int) -> None:
    await _deliver(
        user_id,
        event="auction_complete",
        payload={"auctionId": auction_id, "bidsReceived": bids_received},
    )


async def notify_quote_selected(user_id: str, auction_id: str, winner_id: str) -> None:
    await _deliver(
        user_id,
        event="quote_selected",
        payload={"auctionId": auction_id, "winnerId": winner_id},
    )


async def _deliver(user_id: str, event: str, payload: dict[str, Any]) -> None:
    # TODO: replace with a real push (Expo push notifications) / SMS
    # (e.g. Twilio) provider before production. Every call site above
    # already has the right event name and payload shape for that swap —
    # only this function needs to change.
    logger.info("notification(user=%s, event=%s): %s", user_id, event, payload)
