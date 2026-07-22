"""Solid pod client — the exchange-service's window into a user's pod.

All access goes through pod-service's JWT-protected `/api/pods/*` routes
(never CSS directly) so pod-service's consent-grant enforcement
(`acl-manager.checkAccess`) applies uniformly regardless of caller. This
service authenticates as itself (`settings.exchange_web_id`), which must
hold an active `ConsentGrant` on the relevant pod paths before any read or
write here will succeed — see `token_service.py` for how that grant is
requested during `POST /api/auctions/initiate`.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import httpx
import jwt

from ..config import settings

_INTERNAL_TOKEN_TTL_SECONDS = 300


def _mint_service_token(user_id: str) -> str:
    """Short-lived internal JWT identifying this service acting on behalf of `user_id`.

    Mirrors pod-service's `authMiddleware` expectations
    (`packages/pod-service/src/middleware/auth.middleware.ts`): `sub` and
    `webId` claims, signed with the shared internal secret.
    """
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "webId": settings.exchange_web_id,
        "iat": now,
        "exp": now + timedelta(seconds=_INTERNAL_TOKEN_TTL_SECONDS),
    }
    return jwt.encode(payload, settings.internal_jwt_secret, algorithm="HS256")


def _auth_headers(user_id: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {_mint_service_token(user_id)}"}


async def get_pod(user_id: str) -> Optional[dict[str, Any]]:
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(f"{settings.pod_service_url}/api/pods/{user_id}", headers=_auth_headers(user_id))
        if resp.status_code == 404:
            return None
        resp.raise_for_status()
        return resp.json()


async def read_resource(user_id: str, path: str) -> Optional[dict[str, Any]]:
    """Reads `path` (e.g. 'insurance/vehicle') from the user's pod, or None if absent/denied."""
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(
            f"{settings.pod_service_url}/api/pods/{user_id}/data/{path}", headers=_auth_headers(user_id)
        )
        if resp.status_code in (403, 404):
            return None
        resp.raise_for_status()
        return resp.json()


async def write_resource(user_id: str, path: str, data: dict[str, Any]) -> None:
    """Writes `data` to `path` in the user's pod. Requires an active Write grant."""
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.put(
            f"{settings.pod_service_url}/api/pods/{user_id}/data/{path}",
            json=data,
            headers=_auth_headers(user_id),
        )
        resp.raise_for_status()


async def fetch_insurance_profile(user_id: str) -> dict[str, Any]:
    """Aggregates the pod resources `rfq_builder.build_risk_vector` needs.

    Fetched as three separate reads (vehicle/drivers/claims each live at
    their own pod path, per `pod-service`'s `initPodStructure`) rather than
    one combined document, since each resource has its own independently
    revocable consent grant.
    """
    vehicle = await read_resource(user_id, "insurance/vehicle")
    drivers_doc = await read_resource(user_id, "insurance/drivers")
    claims_doc = await read_resource(user_id, "insurance/claims")

    return {
        "vehicle": vehicle or {},
        "drivers": (drivers_doc or {}).get("drivers", []),
        "claims": (claims_doc or {}).get("claims", []) if claims_doc else [],
        "address": (drivers_doc or {}).get("drivers", [{}])[0].get("address", {}) if drivers_doc else {},
        "coverTypeRequested": (vehicle or {}).get("coverTypeRequested", "comprehensive"),
    }
