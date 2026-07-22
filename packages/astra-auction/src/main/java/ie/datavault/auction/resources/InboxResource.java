package ie.datavault.auction.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ie.datavault.auction.config.AuctionConfig;
import ie.datavault.auction.modules.AuctionModule;
import ie.datavault.auction.modules.HttpModule;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.logging.Level;
import java.util.logging.Logger;

/**
 * {@code POST /auctioneer/inbox}
 *
 * <p>Receives an RFQ from the exchange-service (see
 * {@code exchange-service/src/services/astra_client.py#submit_rfq}),
 * validates its shape, creates an auction round via {@link AuctionModule},
 * and broadcasts it to every eligible BidderAgent's inbox (conceptually a
 * FIPA-ACL {@code cfp} — call-for-proposals). Responds {@code 202 Accepted}
 * immediately; the auction runs asynchronously and callers poll
 * {@code GET /auctions/:id} (see {@link AuctionResource}) for completion.
 *
 * <p>Registered as a Java handler rather than routed through an ASTRA plan
 * because RFQ intake needs immediate, typed request validation (missing
 * fields must fail fast with a 400) before anything reaches agent-level
 * BDI reasoning.
 */
public final class InboxResource {

    private static final Logger LOG = Logger.getLogger(InboxResource.class.getName());
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private InboxResource() {
    }

    public static void register(HttpModule http, AuctionModule auctionModule, AuctionConfig config) {
        http.registerJavaHandler("POST", "/auctioneer/inbox", (body, pathParams, queryParams) -> {
            try {
                JsonNode rfq = MAPPER.readTree(body);
                requireField(rfq, "rfq_id");
                requireField(rfq, "risk_vector");
                int bidWindowSeconds = rfq.path("bid_window_seconds").asInt(30);

                String auctionId = auctionModule.create(
                        rfq.get("rfq_id").asText(),
                        rfq.get("risk_vector").toString(),
                        bidWindowSeconds);

                List<AuctionModule.BidderEndpoint> bidders = new ArrayList<>();
                if (rfq.has("eligible_insurer_ids")) {
                    for (JsonNode idNode : rfq.get("eligible_insurer_ids")) {
                        String id = idNode.asText();
                        // Bidder inboxes live on this same JVM's HTTP server — the
                        // MAMS pattern exposes even in-process agent inboxes
                        // uniformly as REST resources.
                        bidders.add(new AuctionModule.BidderEndpoint(
                                id, "http://localhost:" + config.auctionPort() + "/bidders/" + id + "/inbox"));
                    }
                }
                auctionModule.broadcastRfq(auctionId, bidders);

                String responseBody = MAPPER.writeValueAsString(Map.of("auctionId", auctionId));
                return new HttpModule.HttpCallResult(202, responseBody);
            } catch (IllegalArgumentException validationError) {
                return errorResponse(400, "VALIDATION_ERROR", validationError.getMessage());
            } catch (Exception e) {
                LOG.log(Level.WARNING, "InboxResource: failed to process RFQ", e);
                return errorResponse(500, "INTERNAL_ERROR", "Failed to process RFQ");
            }
        });
    }

    private static void requireField(JsonNode node, String field) {
        if (!node.has(field)) {
            throw new IllegalArgumentException("RFQ missing required field: " + field);
        }
    }

    private static HttpModule.HttpCallResult errorResponse(int status, String code, String message) {
        try {
            return new HttpModule.HttpCallResult(status, MAPPER.writeValueAsString(Map.of("error", message, "code", code)));
        } catch (Exception e) {
            return new HttpModule.HttpCallResult(status, "{\"error\":\"" + message + "\"}");
        }
    }
}
