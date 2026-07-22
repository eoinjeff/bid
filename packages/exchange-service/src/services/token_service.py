"""Data access token issuance/revocation.

Distinct from the *initial* consent grant (which the consumer app requests
directly from pod-service before ever calling `POST /api/auctions/initiate`
— see `routes/auction_routes.py`): this module handles the *second* grant,
made only once an auction has a winner, giving that specific insurer
ongoing Read access to fulfil the policy. Until a winner is selected, no
insurer — including whoever eventually wins — has ever been granted direct
pod access; they only ever saw the anonymised `RiskVector` broadcast by
`rfq_builder`.
"""

import httpx

from ..config import settings

_WINNER_GRANT_VALID_HOURS = 24 * 30  # 30 days — enough to issue a policy; revisit for production.


def insurer_web_id(insurer_id: str) -> str:
    """Synthetic WebID convention for insurer agents.

    ASTRA BidderAgents are identified by a plain string id (e.g.
    'axa-ie-mock'), not a dereferenceable WebID — this convention is what
    lets pod-service's WebID-shaped `grantedTo` field represent them
    without requiring every mock insurer to run a real Solid identity.
    TODO: replace with each insurer's real registered WebID once insurer
    onboarding issues one (see docs/solid-protocol.md).
    """
    return f"https://insurers.datavault.ie/{insurer_id}/webid#me"


async def release_winner_token(user_id: str, winner_insurer_id: str, granted_fields: list[str]) -> dict:
    """Grants the winning insurer Read access to the consented pod fields.

    Called from `POST /api/auctions/:id/select` once the user has chosen a
    quote. Returns the new `ConsentGrant`.
    """
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            f"{settings.pod_service_url}/api/consent/grant",
            json={
                "userId": user_id,
                "grantedTo": insurer_web_id(winner_insurer_id),
                "grantedFields": granted_fields,
                "modes": ["Read"],
                "validForHours": _WINNER_GRANT_VALID_HOURS,
                "purpose": f"Insurance policy fulfilment — {winner_insurer_id}",
            },
            headers=await _service_auth_headers(user_id),
        )
        resp.raise_for_status()
        return resp.json()


async def revoke_grant(token_id: str, user_id: str) -> None:
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.delete(
            f"{settings.pod_service_url}/api/consent/{token_id}", headers=await _service_auth_headers(user_id)
        )
        if resp.status_code != 404:
            resp.raise_for_status()


async def _service_auth_headers(user_id: str) -> dict[str, str]:
    # Reuses the same internal-JWT convention as pod_client.py.
    from .pod_client import _mint_service_token  # local import avoids a circular module load at startup

    return {"Authorization": f"Bearer {_mint_service_token(user_id)}"}
