package ie.datavault.auction.modules;

import com.astralanguage.astra.core.ASTRAModule;
import com.astralanguage.astra.core.AgentRuntime;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.ObjectMapper;
import ie.datavault.auction.config.AuctionConfig;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.logging.Level;
import java.util.logging.Logger;
import redis.clients.jedis.JedisPooled;

/**
 * ASTRA module providing auction-domain actions to agents.
 *
 * <h2>ASTRA actions exposed</h2>
 * <ul>
 *   <li>{@code auction.create(+RfqId, +RiskVectorJson, +BidWindowSeconds, -AuctionId)}</li>
 *   <li>{@code auction.broadcast_rfq(+AuctionId, +RegisteredBidders)} — POSTs the RFQ
 *       to each bidder's inbox URL (see {@link BidderEndpoint}).</li>
 *   <li>{@code auction.record_bid(+AuctionId, +BidderId, +BidJson)} — validates and
 *       records a bid; fires {@code +bid_received}.</li>
 *   <li>{@code auction.close(+AuctionId)} — closes the bid window, ranks bids, fires
 *       {@code +auction_closed}.</li>
 *   <li>{@code auction.rank_bids(+AuctionId, -RankedBidList)}</li>
 *   <li>{@code auction.release_token(+AuctionId, +WinnerId, +ConsentToken)} — POSTs the
 *       consent token to the exchange-service webhook callback.</li>
 * </ul>
 *
 * <p>All state lives in an in-memory {@link ConcurrentHashMap} (fast path for
 * the REST resources) and is mirrored to Redis under {@code astra:auction:*}
 * for durability across restarts.
 *
 * <p>This module intentionally does <b>not</b> decide what any agent bids —
 * that is exactly the BDI reasoning left to the {@code .astra} stubs
 * (see {@code src/main/astra/BidderAgent.astra}). This module only manages
 * auction lifecycle and bookkeeping around bids that agents choose to submit.
 */
public class AuctionModule extends ASTRAModule {

    private static final Logger LOG = Logger.getLogger(AuctionModule.class.getName());
    private static final ObjectMapper MAPPER = new ObjectMapper().setSerializationInclusion(JsonInclude.Include.NON_NULL);
    private static final String REDIS_KEY_PREFIX = "astra:auction:";

    private final Map<String, AuctionState> auctions = new ConcurrentHashMap<>();
    private final JedisPooled redis;
    private final AuctionConfig config;
    private final HttpModule httpModule;
    private AgentRuntime runtime;

    public AuctionModule(AuctionConfig config, HttpModule httpModule) {
        this.config = config;
        this.httpModule = httpModule;
        this.redis = new JedisPooled(java.net.URI.create(config.redisUrl()));
    }

    public void setRuntime(AgentRuntime runtime) {
        this.runtime = runtime;
    }

    // --- ASTRA action: auction.create/4 ---
    public String create(String rfqId, String riskVectorJson, int bidWindowSeconds) {
        String auctionId = UUID.randomUUID().toString();
        AuctionState state = new AuctionState();
        state.auctionId = auctionId;
        state.rfqId = rfqId;
        state.status = "pending";
        state.riskVectorJson = riskVectorJson;
        state.createdAt = Instant.now();
        state.bidWindowClosesAt = Instant.now().plusSeconds(bidWindowSeconds);
        state.bids = new ArrayList<>();
        state.fraudFlags = new ArrayList<>();

        auctions.put(auctionId, state);
        persist(state);
        LOG.info(() -> "AuctionModule: created auction " + auctionId + " for RFQ " + rfqId);
        return auctionId;
    }

    // --- ASTRA action: auction.broadcast_rfq/2 ---
    public void broadcastRfq(String auctionId, List<BidderEndpoint> registeredBidders) {
        AuctionState state = requireState(auctionId);
        state.status = "open";
        persist(state);

        String rfqPayload;
        try {
            rfqPayload = MAPPER.writeValueAsString(Map.of(
                    "auction_id", auctionId,
                    "rfq_id", state.rfqId,
                    "risk_vector", MAPPER.readTree(state.riskVectorJson),
                    "bid_window_closes_at", state.bidWindowClosesAt.toString()));
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialise RFQ broadcast payload for auction " + auctionId, e);
        }

        for (BidderEndpoint bidder : registeredBidders) {
            httpModule.post(bidder.inboxUrl(), rfqPayload).whenComplete((result, err) -> {
                if (err != null || result.statusCode() >= 400) {
                    LOG.warning(() -> "AuctionModule: RFQ broadcast to bidder " + bidder.id()
                            + " at " + bidder.inboxUrl() + " failed (" + (err != null ? err.getMessage() : result.statusCode()) + ")");
                }
            });
        }
    }

    // --- ASTRA action: auction.record_bid/3 ---
    public void recordBid(String auctionId, String bidderId, String bidJson) {
        AuctionState state = requireState(auctionId);
        try {
            Bid bid = MAPPER.readValue(bidJson, Bid.class);
            bid.auctionId = auctionId;
            bid.insurerAgentId = bidderId;
            if (bid.id == null) bid.id = UUID.randomUUID().toString();
            if (bid.submittedAt == null) bid.submittedAt = Instant.now().toString();
            bid.valid = validateBid(bid);
            state.bids.add(bid);
            persist(state);

            if (runtime != null) {
                runtime.fireEvent("AuctioneerAgent", "bid_received", auctionId, bidderId, bid.bidPrice);
                runtime.fireEvent("FraudAgent", "bid_received", auctionId, bidderId, bid.bidPrice);
            }
            notifyExchangeOfBid(auctionId, bid);
        } catch (Exception e) {
            LOG.log(Level.WARNING, "AuctionModule: rejected malformed bid from " + bidderId + " for auction " + auctionId, e);
        }
    }

    // --- ASTRA action: auction.close/1 ---
    public void close(String auctionId) {
        AuctionState state = requireState(auctionId);
        state.status = state.bids.isEmpty() ? "cancelled" : "closed";
        state.rankedBids = rankBids(auctionId);
        if (!state.rankedBids.isEmpty()) {
            state.winnerId = state.rankedBids.get(0).insurerAgentId;
        }
        state.closedAt = Instant.now();
        persist(state);

        if (runtime != null) {
            runtime.fireEvent("ResultAgent", "auction_closed", auctionId);
        }
        notifyExchangeOfCompletion(state);
    }

    /** POSTs a single bid event to EXCHANGE_CALLBACK bid webhook, for the exchange-service's WebSocket fan-out. */
    private void notifyExchangeOfBid(String auctionId, Bid bid) {
        try {
            String payload = MAPPER.writeValueAsString(Map.of(
                    "auctionId", auctionId,
                    "insurerAgentId", bid.insurerAgentId,
                    "bidPrice", bid.bidPrice,
                    "proposedPremium", bid.proposedPremium));
            httpModule.post(config.bidCallbackUrl(), payload);
        } catch (Exception e) {
            LOG.log(Level.WARNING, "AuctionModule: failed to notify exchange of bid receipt", e);
        }
    }

    // --- ASTRA action: auction.rank_bids/2 ---
    public List<Bid> rankBids(String auctionId) {
        AuctionState state = requireState(auctionId);
        return state.bids.stream()
                .filter(b -> b.valid)
                .sorted(Comparator.comparingDouble(b -> b.proposedPremium))
                .toList();
    }

    // --- ASTRA action: auction.release_token/3 ---
    public void releaseToken(String auctionId, String winnerId, String consentToken) {
        AuctionState state = requireState(auctionId);
        try {
            String payload = MAPPER.writeValueAsString(Map.of(
                    "auction_id", auctionId,
                    "winner_id", winnerId,
                    "consent_token", consentToken));
            httpModule.post(config.exchangeCallbackUrl(), payload).whenComplete((result, err) -> {
                if (err != null || result.statusCode() >= 400) {
                    LOG.warning(() -> "AuctionModule: token release callback for auction " + auctionId + " failed");
                }
            });
        } catch (Exception e) {
            LOG.log(Level.WARNING, "AuctionModule: failed to release token for auction " + auctionId, e);
        }
    }

    public AuctionState getState(String auctionId) {
        return auctions.get(auctionId);
    }

    private AuctionState requireState(String auctionId) {
        AuctionState state = auctions.get(auctionId);
        if (state == null) {
            throw new IllegalArgumentException("No such auction: " + auctionId);
        }
        return state;
    }

    private boolean validateBid(Bid bid) {
        return bid.proposedPremium > 0 && bid.bidPrice >= 0 && bid.insurerAgentId != null;
    }

    private void persist(AuctionState state) {
        try {
            redis.set(REDIS_KEY_PREFIX + state.auctionId, MAPPER.writeValueAsString(state));
        } catch (Exception e) {
            LOG.log(Level.WARNING, "AuctionModule: failed to persist auction " + state.auctionId + " to Redis", e);
        }
    }

    private void notifyExchangeOfCompletion(AuctionState state) {
        try {
            String payload = MAPPER.writeValueAsString(state);
            httpModule.post(config.exchangeCallbackUrl(), payload);
        } catch (Exception e) {
            LOG.log(Level.WARNING, "AuctionModule: failed to notify exchange of auction completion", e);
        }
    }

    /** A registered insurer's ASTRA BidderAgent inbox endpoint. */
    public record BidderEndpoint(String id, String inboxUrl) {
    }

    /** Mirrors `packages/shared/src/types/auction.types.ts` Bid. */
    public static class Bid {
        public String id;
        public String auctionId;
        public String insurerAgentId;
        public double bidPrice;
        public double proposedPremium;
        public String coverType;
        public double excess;
        public List<String> additionalBenefits;
        public String submittedAt;
        public boolean valid;
        public String invalidReason;
    }

    /** In-memory + Redis-mirrored state for a single auction round. */
    public static class AuctionState {
        public String auctionId;
        public String rfqId;
        public String status;
        public String riskVectorJson;
        public Instant createdAt;
        public Instant bidWindowClosesAt;
        public Instant closedAt;
        public List<Bid> bids;
        public List<Bid> rankedBids;
        public String winnerId;
        public List<Map<String, Object>> fraudFlags;
    }
}
