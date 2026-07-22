package ie.datavault.auction.resources;

import com.fasterxml.jackson.databind.ObjectMapper;
import ie.datavault.auction.modules.AuctionModule;
import ie.datavault.auction.modules.HttpModule;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * {@code GET /auctions/:id}
 *
 * <p>Returns the current state of an auction round in the flat shape
 * consumed by {@code exchange-service/src/models/auction.py} (the
 * `AuctionResult` Pydantic model parsed by
 * {@code astra_client.get_auction_state}) — {@code auctionId, rfqId,
 * status, bidsReceived, rankedBids, winnerId, winningBid, fraudFlags,
 * closedAt} — rather than nesting ranked bids under a `result` key.
 */
public final class AuctionResource {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private AuctionResource() {
    }

    public static void register(HttpModule http, AuctionModule auctionModule) {
        http.registerJavaHandler("GET", "/auctions/:id", (body, pathParams, queryParams) -> {
            AuctionModule.AuctionState state = auctionModule.getState(pathParams.get("id"));
            if (state == null) {
                return new HttpModule.HttpCallResult(404, "{\"error\":\"No such auction\",\"code\":\"AUCTION_NOT_FOUND\"}");
            }

            List<AuctionModule.Bid> rankedBids = state.rankedBids != null ? state.rankedBids : List.of();
            AuctionModule.Bid winningBid = rankedBids.isEmpty() ? null : rankedBids.get(0);

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("auctionId", state.auctionId);
            payload.put("rfqId", state.rfqId);
            payload.put("status", state.status);
            payload.put("bidsReceived", state.bids != null ? state.bids.size() : 0);
            payload.put("rankedBids", rankedBids);
            payload.put("winnerId", state.winnerId);
            payload.put("winningBid", winningBid);
            payload.put("fraudFlags", state.fraudFlags != null ? state.fraudFlags : List.of());
            payload.put("closedAt", state.closedAt != null ? state.closedAt.toString() : null);

            try {
                return new HttpModule.HttpCallResult(200, MAPPER.writeValueAsString(payload));
            } catch (Exception e) {
                return new HttpModule.HttpCallResult(500, "{\"error\":\"Failed to serialise auction state\"}");
            }
        });
    }
}
