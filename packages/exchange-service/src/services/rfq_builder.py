"""RFQ Builder — the PII firewall.

This module is the most security-critical component in the exchange
service. It receives raw pod data (which may contain PII) and produces an
anonymised RiskVector that is safe to broadcast to insurer agents.

Rules enforced here:
- Date of birth -> age band (never raw DOB in risk vector)
- Full postcode -> postcode area only (first segment: 'D04', not 'D04 X2Y3')
- Vehicle registration -> not included in risk vector (actuarial features only)
- Name, address, phone, email -> never included
- NCB documentation -> NCB years count only

This module is the boundary between the user's private data (in their pod)
and the anonymised actuarial profile that the market sees. If you are
adding a new field to the risk vector, ask first whether it is genuinely
actuarial (affects risk pricing) or an identifier in disguise (e.g. a
combination of fields that is unique enough to re-identify someone) —
`docs/auction-mechanics.md` has the field-by-field rationale.
"""

from datetime import date, datetime

from ..models.risk_vector import RiskVector

_CURRENT_YEAR = datetime.utcnow().year


def build_risk_vector(pod_data: dict) -> RiskVector:
    """Construct an anonymised RiskVector from raw pod data.

    Raises ValueError if required fields (vehicle, at least one driver) are
    missing — better to fail the auction than to broadcast a vector built
    from incomplete/garbage data.
    """
    vehicle = pod_data.get("vehicle")
    if not vehicle:
        raise ValueError("Cannot build RiskVector: pod data has no vehicle")

    drivers = pod_data.get("drivers", [])
    if not drivers:
        raise ValueError("Cannot build RiskVector: pod data has no drivers")
    primary_driver = next((d for d in drivers if d.get("isPrimary")), drivers[0])

    claims = pod_data.get("claims", [])
    postcode = pod_data.get("address", {}).get("postcode", "") or primary_driver.get(
        "address", {}
    ).get("postcode", "")

    return RiskVector(
        vehicle_age_years=_calc_vehicle_age(vehicle.get("year")),
        vehicle_value_band=_band_vehicle_value(vehicle.get("estimatedValue")),
        vehicle_category=vehicle.get("bodyType", "other"),
        fuel_type=vehicle.get("fuelType", "petrol"),
        annual_mileage_band=_band_mileage(vehicle.get("annualMileage")),
        primary_driver_age_band=_dob_to_age_band(primary_driver.get("dateOfBirth")),
        ncb_years=primary_driver.get("ncbYears", 0),
        claims_last_3_years=_count_recent_claims(claims, years=3),
        penalty_points=primary_driver.get("penaltyPoints", 0),
        postcode_area=_extract_postcode_area(postcode),
        named_driver_count=max(0, len(drivers) - 1),
        parking_type=vehicle.get("parkingType", "street"),
        cover_type_requested=pod_data.get("coverTypeRequested", "comprehensive"),
    )


def _calc_vehicle_age(year: int | None) -> int:
    """Vehicle age in whole years. DOB-style precision isn't needed here —
    a vehicle's registration year is not personally identifying on its own."""
    if not year:
        return 0
    return max(0, _CURRENT_YEAR - int(year))


def _band_vehicle_value(value: float | None) -> str:
    v = value or 0
    if v < 10_000:
        return "0-10k"
    if v < 20_000:
        return "10k-20k"
    if v < 30_000:
        return "20k-30k"
    if v < 50_000:
        return "30k-50k"
    if v < 75_000:
        return "50k-75k"
    return "75k+"


def _band_mileage(mileage: int | None) -> str:
    m = mileage or 0
    if m < 5_000:
        return "0-5k"
    if m < 10_000:
        return "5k-10k"
    if m < 15_000:
        return "10k-15k"
    if m < 20_000:
        return "15k-20k"
    if m < 30_000:
        return "20k-30k"
    return "30k+"


def _dob_to_age_band(dob_str: str | None) -> str:
    """Convert date of birth to age band. DOB never leaves this function —
    everything downstream of this call only ever sees the returned band."""
    if not dob_str:
        return "26-35"  # conservative default; should not happen for a valid profile

    dob = date.fromisoformat(dob_str)
    today = date.today()
    age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))

    if age <= 25:
        return "18-25"
    if age <= 35:
        return "26-35"
    if age <= 50:
        return "36-50"
    if age <= 65:
        return "51-65"
    return "65+"


def _extract_postcode_area(postcode: str) -> str:
    """Extract first segment only. 'D04 X2Y3' -> 'D04', 'CO1 4AB' -> 'CO1'."""
    if not postcode:
        return ""
    stripped = postcode.strip().upper()
    if " " in stripped:
        return stripped.split(" ", 1)[0]
    # Eircodes without a space: routing key is always the first 3 characters.
    return stripped[:3]


def _count_recent_claims(claims: list[dict], years: int) -> int:
    cutoff = date.today().replace(year=date.today().year - years)
    count = 0
    for claim in claims:
        claim_date_str = claim.get("claimDate")
        if not claim_date_str:
            continue
        try:
            claim_date = date.fromisoformat(claim_date_str)
        except ValueError:
            continue
        if claim_date >= cutoff:
            count += 1
    return count
