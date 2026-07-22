package ie.datavault.auction;

import ie.datavault.auction.config.AuctionConfig;
import ie.datavault.auction.modules.AuctionModule;
import ie.datavault.auction.modules.HttpModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Exercises {@link AuctionModule}'s lifecycle logic directly (create -&gt;
 * broadcast -&gt; record bids -&gt; close -&gt; rank), independent of any real
 * BDI agent — this is exactly the part of the auction service that does
 * NOT depend on the `.astra` stubs being implemented.
 *
 * <p>Requires a reachable Redis instance at {@code redis://localhost:6379}
 * (e.g. {@code docker compose up redis}) since {@link AuctionModule}
 * mirrors state there for durability. This test class — like the rest of
 * this module — also requires the real {@code astra-core} artifact on the
 * classpath to compile, since {@link AuctionModule} extends
 * {@code ASTRAModule}. See pom.xml and the module README for what's needed
 * to unblock that.
 */
class AuctionResourceTest {

    private AuctionModule auctionModule;

    @BeforeEach
    void setUp() {
        AuctionConfig config = AuctionConfig.forTest(18080, "redis://localhost:6379");
        HttpModule httpModule = HttpModule.getInstance(config.auctionPort());
        auctionModule = new AuctionModule(config, httpModule);
    }

    @Test
    void createReturnsPendingAuction() {
        String auctionId = auctionModule.create("rfq-1", "{\"vehicleAgeYears\":3}", 30);

        assertNotNull(auctionId);
        AuctionModule.AuctionState state = auctionModule.getState(auctionId);
        assertEquals("pending", state.status);
        assertEquals("rfq-1", state.rfqId);
    }

    @Test
    void broadcastOpensTheAuction() {
        String auctionId = auctionModule.create("rfq-2", "{}", 30);
        auctionModule.broadcastRfq(auctionId, List.of());

        assertEquals("open", auctionModule.getState(auctionId).status);
    }

    @Test
    void rankBidsSortsByProposedPremiumAscendingAndExcludesInvalidBids() {
        String auctionId = auctionModule.create("rfq-3", "{}", 30);
        auctionModule.broadcastRfq(auctionId, List.of());

        auctionModule.recordBid(auctionId, "axa-ie-mock", "{\"proposedPremium\":650,\"bidPrice\":5.5,\"coverType\":\"comprehensive\",\"excess\":300}");
        auctionModule.recordBid(auctionId, "allianz-ie-mock", "{\"proposedPremium\":580,\"bidPrice\":6.0,\"coverType\":\"comprehensive\",\"excess\":250}");
        auctionModule.recordBid(auctionId, "invalid-bidder", "{\"proposedPremium\":-1,\"bidPrice\":5.0,\"coverType\":\"comprehensive\",\"excess\":250}");

        List<AuctionModule.Bid> ranked = auctionModule.rankBids(auctionId);

        assertEquals(2, ranked.size());
        assertEquals("allianz-ie-mock", ranked.get(0).insurerAgentId);
        assertTrue(ranked.get(0).proposedPremium < ranked.get(1).proposedPremium);
    }

    @Test
    void closeWithNoBidsCancelsTheAuction() {
        String auctionId = auctionModule.create("rfq-4", "{}", 1);
        auctionModule.broadcastRfq(auctionId, List.of());

        auctionModule.close(auctionId);

        assertEquals("cancelled", auctionModule.getState(auctionId).status);
    }

    @Test
    void closeWithBidsPicksTheCheapestAsWinner() {
        String auctionId = auctionModule.create("rfq-5", "{}", 1);
        auctionModule.broadcastRfq(auctionId, List.of());
        auctionModule.recordBid(auctionId, "fbd-ie-mock", "{\"proposedPremium\":720,\"bidPrice\":4.0,\"coverType\":\"comprehensive\",\"excess\":300}");
        auctionModule.recordBid(auctionId, "aviva-ie-mock", "{\"proposedPremium\":610,\"bidPrice\":5.0,\"coverType\":\"comprehensive\",\"excess\":300}");

        auctionModule.close(auctionId);

        AuctionModule.AuctionState state = auctionModule.getState(auctionId);
        assertEquals("closed", state.status);
        assertEquals("aviva-ie-mock", state.winnerId);
    }
}
