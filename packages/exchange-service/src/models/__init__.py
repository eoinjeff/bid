"""Shared Pydantic base classes for the exchange-service models.

Every model in this package inherits from `CamelModel` so JSON exchanged
with the TypeScript services (pod-service, api-gateway, both frontends) and
the ASTRA Java service uses the same camelCase field names on the wire as
`packages/shared/src/types/*.ts` — no snake_case/camelCase translation
layer needed at the HTTP boundary, only inside Python where snake_case is
idiomatic.
"""

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """Base model: snake_case attributes in Python, camelCase on the wire."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )
