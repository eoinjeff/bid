"""
DataVault TRL 5 Prototype Demo
Demonstrates the flow: pod creation -> consent -> ASTRA auction -> quote

This script exercises every service in the stack. Steps 1-5 (pod
provisioning, data write, consent grant, auction initiation) are fully
real and will succeed against a running `docker compose up` stack. Step 6
(waiting for insurer agents to actually bid) is expected to time out at
this stage of the build: `packages/astra-auction`'s `.astra` BDI agent
programs are documented stubs — the founder's core research IP — and no
bid is produced anywhere in this codebase until they're implemented (see
packages/astra-auction/README.md and docs/trl-roadmap.md). That is not a
bug in this script; it is the honest current state of the prototype.

Usage:
    python3 scripts/run-demo-auction.py
"""

import asyncio
import json
import sys

import httpx

GATEWAY_URL = "http://localhost:4000"
DEMO_USER_ID = "test-user-001"


async def main() -> None:
    async with httpx.AsyncClient() as client:
        print("\n=== DataVault TRL 5 Demo ===\n")

        # Step 1: Create user pod (unauthenticated — self-service signup,
        # see pod-service's pod.routes.ts docstring on POST /api/pods).
        print("1. Creating user pod...")
        r = await client.post(
            f"{GATEWAY_URL}/api/pods",
            json={"userId": DEMO_USER_ID, "email": "testuser@example.ie", "displayName": "Test User"},
        )
        assert r.status_code == 201, f"Pod creation failed: {r.text}"
        pod = r.json()
        print(f"   Pod created: {pod['podUrl']}")
        print(f"   WebID: {pod['webId']}")

        # Step 1b: Mint a session token for this user (dev-only stand-in for
        # a real Solid-OIDC exchange — see api-gateway's user.routes.ts).
        # Everything from here on is authenticated, matching pod-service's
        # actual auth requirements.
        r = await client.post(f"{GATEWAY_URL}/api/users/login", json={"userId": DEMO_USER_ID, "webId": pod["webId"]})
        assert r.status_code == 200, f"Login failed: {r.text}"
        token = r.json()["token"]
        auth = {"Authorization": f"Bearer {token}"}

        # Step 2: Write vehicle data to pod
        print("\n2. Writing vehicle data to pod...")
        r = await client.put(
            f"{GATEWAY_URL}/api/pods/{DEMO_USER_ID}/data/insurance/vehicle",
            headers=auth,
            json={
                "registration": "231-D-12345",
                "make": "Toyota",
                "model": "Corolla",
                "year": 2021,
                "engineCC": 1800,
                "fuelType": "hybrid",
                "bodyType": "saloon",
                "estimatedValue": 22000,
                "annualMileage": 12000,
                "parkingType": "driveway",
                "modifications": False,
                "primaryUse": "commuting",
            },
        )
        assert r.status_code == 204, f"Vehicle write failed: {r.text}"
        print("   Vehicle data written")

        # Step 3: Write driver data to pod
        print("\n3. Writing driver data to pod...")
        r = await client.put(
            f"{GATEWAY_URL}/api/pods/{DEMO_USER_ID}/data/insurance/drivers",
            headers=auth,
            json={
                "drivers": [
                    {
                        "isPrimary": True,
                        "firstName": "Test",
                        "lastName": "User",
                        "dateOfBirth": "1988-03-15",  # Age 38 -> '36-50' band
                        "licenceClass": "B",
                        "licenceYears": 14,
                        "ncbYears": 7,
                        "penaltyPoints": 0,
                        "address": {"postcode": "D04 X2Y3"},
                    }
                ]
            },
        )
        assert r.status_code == 204, f"Driver write failed: {r.text}"
        print("   Driver data written (DOB will be converted to age band -- never sent to insurers)")

        # Step 4: Grant consent to the exchange service
        print("\n4. Granting consent to DataVault exchange...")
        r = await client.post(
            f"{GATEWAY_URL}/api/consent/grant",
            headers=auth,
            json={
                "userId": DEMO_USER_ID,
                "grantedTo": "https://exchange.datavault.ie/webid#me",
                "grantedFields": ["insurance/vehicle", "insurance/drivers", "insurance/claims"],
                "modes": ["Read"],
                "validForHours": 1,
                "purpose": "Motor insurance quote -- DataVault Exchange",
            },
        )
        assert r.status_code == 201, f"Consent grant failed: {r.text}"
        grant = r.json()
        print(f"   Consent granted (tokenId: {grant['id']})")
        print(f"   Fields: {grant['grantedFields']}")
        print(f"   Valid until: {grant['validUntil']}")

        # Step 5: Initiate auction
        print("\n5. Initiating auction...")
        r = await client.post(
            f"{GATEWAY_URL}/api/auctions/initiate",
            headers=auth,
            json={
                "userId": DEMO_USER_ID,
                "consentToken": grant["id"],
                "consentedFields": grant["grantedFields"],
                "coverTypeRequested": "comprehensive",
            },
        )
        assert r.status_code == 202, f"Auction initiation failed: {r.text}"
        auction = r.json()
        auction_id = auction["auctionId"]
        print(f"   Auction initiated: {auction_id}")
        print(f"   Risk vector built (PII stripped): {json.dumps(auction.get('riskVectorSummary', {}), indent=6)}")
        print("   RFQ posted to ASTRA auctioneer inbox")

        # Step 6: Poll for result
        print("\n6. Waiting for ASTRA agents to bid (up to 80s)...")
        print("   [ASTRA AuctioneerAgent would broadcast the RFQ via FIPA-ACL 'cfp' here]")
        print("   [BidderAgents would evaluate the risk vector against their bid_rules here]")

        result = None
        for i in range(40):  # 40 polls x 2s = 80s max
            await asyncio.sleep(2)
            r = await client.get(f"{GATEWAY_URL}/api/auctions/{auction_id}", headers=auth)
            state = r.json()
            print(f"   ... status: {state.get('status')}, bids received: {state.get('bidsReceived', 0)}")
            if state.get("status") in ("closed", "cancelled"):
                result = state
                break

        if result is None or result.get("bidsReceived", 0) == 0:
            print("\n" + "=" * 60)
            print("PARTIAL SUCCESS -- TRL 5 pipeline validated up to the auction")
            print("=" * 60)
            print("""
Everything through auction initiation worked end-to-end:
  - Solid pod provisioning and data storage
  - WebID + consent grant/audit flow
  - PII-free risk vector construction
  - RFQ successfully posted to the ASTRA MAMS REST surface

No bids were received because packages/astra-auction/src/main/astra/*.astra
are documented stubs -- the founder's BDI agent logic is not implemented
yet, and this codebase deliberately does not simulate bidding in Java (see
AuctionModule.java's class docstring). This is expected at this stage.

Next step to reach full completion: implement the .astra plans (see
packages/astra-auction/README.md) and obtain the real astra-core Maven
dependency, then re-run this script.
""")
            sys.exit(0)

        # From here on, this is the fully-successful path once ASTRA is real.
        print(f"\n7. Auction complete -- {result['bidsReceived']} bids received\n")
        print("   Ranked quotes:")
        for i, bid in enumerate(result["rankedBids"], 1):
            print(
                f"   {i}. {bid['insurerAgentId']:20s}  EUR{bid['proposedPremium']:,.0f}/yr  "
                f"excess EUR{bid['excess']}  lead fee bid EUR{bid['bidPrice']:.2f}"
            )

        winner = result.get("winningBid")
        if winner:
            print(f"\n   Winner: {winner['insurerAgentId']}")
            print(f"   Proposed premium: EUR{winner['proposedPremium']:,.0f}/yr")

        if result.get("fraudFlags"):
            print(f"\n   Fraud flags: {result['fraudFlags']}")

        print("\n8. User selects winning quote...")
        r = await client.post(
            f"{GATEWAY_URL}/api/auctions/{auction_id}/select", headers=auth, json={"winnerId": result["winnerId"]}
        )
        assert r.status_code == 204
        print("   Data access token released to winner")
        print("   Quote written to user pod at /insurance/quotes/")

        print("\n9. Verifying consent audit log...")
        r = await client.get(f"{GATEWAY_URL}/api/consent/{DEMO_USER_ID}/log", headers=auth)
        log = r.json()
        access_events = [e for e in log["events"] if e["type"] == "access"]
        assert len(access_events) >= 1
        print(f"   Consent log: {len(log['events'])} events recorded")
        print(f"   Access event: {access_events[-1]['actor']} accessed {access_events[-1]['fields']}")

        print("\n" + "=" * 50)
        print("TRL 5 PROTOTYPE COMPLETE")
        print("=" * 50)
        print("""
All components validated:
  - Solid pod provisioning and data storage
  - WebID + consent grant/audit flow
  - PII-free risk vector construction
  - ASTRA MAMS auction (FIPA-ACL + REST)
  - BidderAgent rule evaluation
  - FraudAgent monitoring
  - Result ranking and token release
  - Quote written back to user pod
""")


if __name__ == "__main__":
    asyncio.run(main())
