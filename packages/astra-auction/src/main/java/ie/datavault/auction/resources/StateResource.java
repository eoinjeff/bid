package ie.datavault.auction.resources;

import com.astralanguage.astra.core.AgentRuntime;
import com.fasterxml.jackson.databind.ObjectMapper;
import ie.datavault.auction.modules.HttpModule;

import java.util.Map;

/**
 * {@code GET /auctioneer/state} and {@code GET /bidders/:id/state}
 *
 * <p>Returns the serialised belief base of the named ASTRA agent, as
 * consumed by the exchange-service (auction-completion polling) and the
 * sell-side dashboard (agent status display).
 *
 * <p>Belief serialisation is delegated to {@code AgentRuntime.getBeliefs(agentId)}
 * — an assumed astra-core API (see {@code HttpModule}'s class-level "Assumed
 * ASTRA module API" note). Reconcile the method name/signature here once the
 * real API is available.
 */
public final class StateResource {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private StateResource() {
    }

    public static void register(HttpModule http, AgentRuntime runtime) {
        http.registerJavaHandler("GET", "/auctioneer/state", (body, pathParams, queryParams) ->
                beliefsResponse(runtime, "AuctioneerAgent"));

        http.registerJavaHandler("GET", "/bidders/:id/state", (body, pathParams, queryParams) ->
                beliefsResponse(runtime, "BidderAgent_" + pathParams.get("id")));
    }

    private static HttpModule.HttpCallResult beliefsResponse(AgentRuntime runtime, String agentId) {
        try {
            Map<String, Object> beliefs = runtime.getBeliefs(agentId);
            return new HttpModule.HttpCallResult(200, MAPPER.writeValueAsString(beliefs));
        } catch (Exception e) {
            return new HttpModule.HttpCallResult(503,
                    "{\"error\":\"Agent belief base unavailable\",\"code\":\"AGENT_STATE_UNAVAILABLE\",\"agentId\":\"" + agentId + "\"}");
        }
    }
}
