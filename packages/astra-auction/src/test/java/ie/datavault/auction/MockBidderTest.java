package ie.datavault.auction;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ie.datavault.auction.config.AuctionConfig;
import ie.datavault.auction.modules.AuctionModule;
import ie.datavault.auction.modules.HttpModule;
import ie.datavault.auction.resources.AuctionResource;
import ie.datavault.auction.resources.InboxResource;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * End-to-end exercise of the REST surface a real insurer BidderAgent will
 * eventually drive: RFQ intake ({@code InboxResource}) through to result
 * retrieval ({@code AuctionResource}).
 *
 * <p>There is no real BidderAgent yet — {@code BidderAgent.astra} is a
 * documented stub (see the module README) — so this test plays the role of
 * a mock bidder itself by calling {@link AuctionModule#recordBid} directly,
 * exactly as the real BidderAgent's {@code +!submit_bid} plan will do once
 * implemented (via {@code auction.record_bid/3}). Everything downstream of
 * that call (ranking, closing, result serialisation) is exercised for real.
 */
class MockBidderTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Test
    void rfqIntakeThroughToClosedResultForAMockBidder() throws Exception {
        AuctionConfig config = AuctionConfig.forTest(18081, "redis://localhost:6379");
        HttpModule httpModule = HttpModule.getInstance(config.auctionPort());
        AuctionModule auctionModule = new AuctionModule(config, httpModule);

        InboxResource.register(httpModule, auctionModule, config);
        AuctionResource.register(httpModule, auctionModule);

        String rfqJson = MAPPER.writeValueAsString(Map.of(
                "rfq_id", "rfq-mock-1",
                "risk_vector", Map.of(
                        "vehicleAgeYears", 3,
                        "vehicleValueBand", "20k-30k",
                        "primaryDriverAgeBand", "36-50",
                        "ncbYears", 7),
                "eligible_insurer_ids", java.util.List.of("axa-ie-mock", "aviva-ie-mock"),
                "bid_window_seconds", 30));

        HttpModule.HttpCallResult inboxResult = httpModule.dispatchForTest("POST", "/auctioneer/inbox", rfqJson, Map.of());
        assertEquals(202, inboxResult.statusCode());

        JsonNode inboxBody = MAPPER.readTree(inboxResult.body());
        String auctionId = inboxBody.get("auctionId").asText();

        // Stand-in for the real BidderAgent's +!submit_bid plan (see class docstring).
        auctionModule.recordBid(auctionId, "aviva-ie-mock",
                "{\"proposedPremium\":640,\"bidPrice\":6.25,\"coverType\":\"comprehensive\",\"excess\":300}");

        auctionModule.close(auctionId);

        HttpModule.HttpCallResult auctionResult = httpModule.dispatchForTest("GET", "/auctions/" + auctionId, "", Map.of());
        assertEquals(200, auctionResult.statusCode());

        JsonNode resultBody = MAPPER.readTree(auctionResult.body());
        assertEquals("closed", resultBody.get("status").asText());
        assertEquals("aviva-ie-mock", resultBody.get("winnerId").asText());
        assertEquals(1, resultBody.get("bidsReceived").asInt());
        assertTrue(resultBody.get("rankedBids").isArray());
    }
}
