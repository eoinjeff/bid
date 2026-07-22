"""ASTRA Auction Service HTTP client.

The exchange service treats the ASTRA MAS as a black-box REST
microservice — see `packages/astra-auction/README.md` for what's actually
behind this HTTP interface. This client is the *only* place in this
service that knows the ASTRA service's URL shape; nowhere else should
construct an `astra_auction_url` path directly.

The ASTRA service is autonomous — once an RFQ is posted to the auctioneer
inbox, the agents run the auction independently. We poll for completion
rather than blocking, since the auction runs on the ASTRA agent scheduler,
not this request's thread. `webhook_routes.py` handles the push path for
production; polling here is the TRL 5 fallback and always works regardless
of whether the push path is wired up.
"""

import asyncio

import httpx

from ..config import settings
from ..models.auction import AuctionResult
from ..models.rfq import RFQ


class AstraClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.astra_auction_url).rstrip("/")
        self._client = httpx.AsyncClient(timeout=10.0)

    async def submit_rfq(self, rfq: RFQ) -> str:
        """POST the RFQ to the ASTRA auctioneer inbox. Returns the assigned auction_id."""
        response = await self._client.post(
            f"{self.base_url}/auctioneer/inbox",
            json={
                "rfq_id": rfq.id,
                "risk_vector": rfq.risk_vector.model_dump(by_alias=True),
                "consent_token": rfq.consent_token,
                "eligible_insurer_ids": rfq.eligible_insurer_ids,
                "bid_window_seconds": rfq.bid_window_seconds,
                "created_at": rfq.created_at,
                "expires_at": rfq.expires_at,
            },
        )
        response.raise_for_status()
        return response.json()["auctionId"]

    async def poll_result(
        self,
        auction_id: str,
        poll_interval_seconds: float | None = None,
        timeout_seconds: float | None = None,
    ) -> AuctionResult:
        """Poll `GET /auctions/:id` until status is 'closed' or 'cancelled'.

        Raises `TimeoutError` if the auction does not complete within
        `timeout_seconds`. Until the ASTRA `.astra` bidder logic exists
        (see `packages/astra-auction/README.md`), every auction will
        legitimately hit this timeout — that's expected at this stage of
        the build, not a bug in this client.
        """
        interval = poll_interval_seconds or settings.auction_poll_interval_seconds
        timeout = timeout_seconds or settings.auction_poll_timeout_seconds

        deadline = asyncio.get_event_loop().time() + timeout
        while asyncio.get_event_loop().time() < deadline:
            result = await self.get_auction_state(auction_id)
            if result.status in ("closed", "cancelled"):
                return result
            await asyncio.sleep(interval)
        raise TimeoutError(f"Auction {auction_id} did not complete within {timeout}s")

    async def get_auction_state(self, auction_id: str) -> AuctionResult:
        response = await self._client.get(f"{self.base_url}/auctions/{auction_id}")
        response.raise_for_status()
        return AuctionResult(**response.json())

    async def update_insurer_strategy(self, insurer_id: str, bid_rules: dict) -> None:
        """Push updated bid rules to a BidderAgent's belief base."""
        response = await self._client.put(f"{self.base_url}/bidders/{insurer_id}/strategy", json=bid_rules)
        response.raise_for_status()

    async def get_insurer_state(self, insurer_id: str) -> dict:
        """Fetch a BidderAgent's belief state — used by the sell-side dashboard."""
        response = await self._client.get(f"{self.base_url}/bidders/{insurer_id}/state")
        response.raise_for_status()
        return response.json()

    async def aclose(self) -> None:
        await self._client.aclose()


astra_client = AstraClient()
