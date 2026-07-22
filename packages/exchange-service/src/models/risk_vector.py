"""Mirrors `packages/shared/src/types/auction.types.ts` RiskVector.

This is the PII-free actuarial profile broadcast to insurer BidderAgents —
see `services/rfq_builder.py` for the enforcement point that constructs one
of these from raw (potentially PII-containing) pod data.
"""

from typing import Literal, Optional

from . import CamelModel

VehicleValueBand = Literal["0-10k", "10k-20k", "20k-30k", "30k-50k", "50k-75k", "75k+"]
VehicleCategory = Literal["saloon", "hatchback", "estate", "suv", "coupe", "van", "other"]
FuelType = Literal["petrol", "diesel", "electric", "hybrid", "plugin_hybrid"]
AnnualMileageBand = Literal["0-5k", "5k-10k", "10k-15k", "15k-20k", "20k-30k", "30k+"]
DriverAgeBand = Literal["18-25", "26-35", "36-50", "51-65", "65+"]
ParkingType = Literal["garage", "driveway", "street", "car_park"]
CoverType = Literal["comprehensive", "third_party_fire_theft", "third_party"]


class RiskVector(CamelModel):
    vehicle_age_years: int
    vehicle_value_band: VehicleValueBand
    vehicle_category: VehicleCategory
    fuel_type: FuelType
    annual_mileage_band: AnnualMileageBand
    primary_driver_age_band: DriverAgeBand
    primary_driver_gender: Optional[Literal["male", "female", "not_specified"]] = None
    ncb_years: int
    claims_last_3_years: int
    penalty_points: int
    postcode_area: str
    named_driver_count: int
    parking_type: ParkingType
    cover_type_requested: CoverType
