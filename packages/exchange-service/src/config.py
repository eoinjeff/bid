"""Environment-driven configuration, validated once at import time.

Mirrors the same fail-fast-on-startup philosophy used by pod-service's
config.ts and astra-auction's AuctionConfig.java — a missing env var should
be a loud, immediate error, not a confusing failure three requests later.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    pod_service_url: str
    astra_auction_url: str
    redis_url: str
    database_url: str

    # Signs the short-lived internal service JWTs used to call pod-service's
    # JWT-protected routes — must match pod-service's JWT_SECRET.
    internal_jwt_secret: str
    # This service's own WebID, used as the `grantedTo` / actor identity
    # when it requests and consumes consent grants on a user's pod.
    exchange_web_id: str = "https://exchange.datavault.ie/webid#me"

    port: int = 8000
    env: str = "development"

    # How long to poll an ASTRA auction for completion before giving up —
    # see services/astra_client.py AstraClient.poll_result.
    auction_poll_timeout_seconds: float = 120.0
    auction_poll_interval_seconds: float = 2.0


settings = Settings()  # type: ignore[call-arg]  # populated from environment
