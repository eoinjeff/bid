#!/usr/bin/env bash
# Registers 4 mock insurer agents with meaningfully different risk
# appetites, via the exchange-service (through api-gateway) so auction
# results actually vary once the ASTRA .astra bidder logic exists.
#
# Registration itself (writing to exchange-service's Postgres, and pushing
# bid rules to ASTRA once an agent exists for them) works today — it's only
# the *auction* that won't produce bids until packages/astra-auction's
# .astra stubs are implemented. See docs/trl-roadmap.md.
set -euo pipefail

GATEWAY_URL="${GATEWAY_URL:-http://localhost:4000}"
ASTRA_URL="${ASTRA_URL:-http://astra-auction:8080}"

echo "Minting an insurer-scoped token for seeding..."
TOKEN=$(curl -sf -X POST "$GATEWAY_URL/api/users/login" \
  -H "Content-Type: application/json" \
  -d '{"userId": "seed-script"}' | python3 -c 'import sys, json; print(json.load(sys.stdin)["token"])')

register() {
  local id="$1" name="$2" rules="$3"
  echo "Registering $name ($id)..."
  curl -sf -X POST "$GATEWAY_URL/api/insurers/register" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN" \
    -d "{
      \"id\": \"$id\",
      \"name\": \"$name\",
      \"astraInboxUrl\": \"$ASTRA_URL/bidders/$id/inbox\",
      \"astraStateUrl\": \"$ASTRA_URL/bidders/$id/state\",
      \"bidRules\": $rules
    }" > /dev/null
}

# AXA Ireland (Mock) — mainstream risk appetite, excludes young drivers.
register "axa-ie-mock" "AXA Ireland (Mock)" '{
  "maxClaimsLast3Years": 1,
  "minNcbYears": 2,
  "excludedAgeBands": ["18-25"],
  "excludedPostcodeAreas": [],
  "maxVehicleValueBand": "50k-75k",
  "baseLeadPrice": 5.50,
  "ncbMultiplier": 1.08,
  "claimsPenalty": 1.50,
  "aggressiveMode": false,
  "maxDailyBudget": 500,
  "maxBidsPerHour": 50
}'

# Allianz Ireland (Mock) — appetite for high NCB drivers, bids aggressively.
register "allianz-ie-mock" "Allianz Ireland (Mock)" '{
  "maxClaimsLast3Years": 2,
  "minNcbYears": 4,
  "excludedAgeBands": [],
  "excludedPostcodeAreas": [],
  "maxVehicleValueBand": "75k+",
  "baseLeadPrice": 7.00,
  "ncbMultiplier": 1.15,
  "claimsPenalty": 2.00,
  "aggressiveMode": true,
  "maxDailyBudget": 800,
  "maxBidsPerHour": 40
}'

# FBD Insurance (Mock) — rural/agricultural focus, broad age acceptance.
register "fbd-ie-mock" "FBD Insurance (Mock)" '{
  "maxClaimsLast3Years": 2,
  "minNcbYears": 0,
  "excludedAgeBands": [],
  "excludedPostcodeAreas": ["D01", "D02", "D04"],
  "maxVehicleValueBand": "30k-50k",
  "baseLeadPrice": 4.50,
  "ncbMultiplier": 1.05,
  "claimsPenalty": 1.25,
  "aggressiveMode": false,
  "maxDailyBudget": 400,
  "maxBidsPerHour": 60
}'

# Aviva Ireland (Mock) — electric vehicle specialist, EV premium discount
# applied upstream in the bidder's pricing logic (not modelled in bid_rules
# directly — see BidderAgent.astra's +!evaluate_rfq plan).
register "aviva-ie-mock" "Aviva Ireland (Mock)" '{
  "maxClaimsLast3Years": 1,
  "minNcbYears": 1,
  "excludedAgeBands": ["18-25"],
  "excludedPostcodeAreas": [],
  "maxVehicleValueBand": "75k+",
  "baseLeadPrice": 6.00,
  "ncbMultiplier": 1.10,
  "claimsPenalty": 1.75,
  "aggressiveMode": false,
  "maxDailyBudget": 600,
  "maxBidsPerHour": 45
}'

echo "Done. 4 mock insurers registered."
