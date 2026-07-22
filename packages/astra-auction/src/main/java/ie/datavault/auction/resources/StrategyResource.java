package ie.datavault.auction.resources;

import com.astralanguage.astra.core.AgentRuntime;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ie.datavault.auction.modules.HttpModule;

/**
 * {@code PUT /bidders/:id/strategy}
 *
 * <p>Receives updated {@code BidRules} JSON from the sell-side SaaS
 * dashboard (via {@code exchange-service}'s
 * {@code astra_client.update_insurer_strategy}) and delivers it to the
 * corresponding BidderAgent as a belief update — the runtime
 * reconfiguration path described in the MAMS spec: no agent restart
 * required. Concretely, this fires the {@code +!update_strategy(NewRules)}
 * plan defined in the {@code BidderAgent.astra} stub.
 */
public final class StrategyResource {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private StrategyResource() {
    }

    public static void register(HttpModule http, AgentRuntime runtime) {
        http.registerJavaHandler("PUT", "/bidders/:id/strategy", (body, pathParams, queryParams) -> {
            String agentId = "BidderAgent_" + pathParams.get("id");
            try {
                JsonNode rules = MAPPER.readTree(body);
                runtime.fireEvent(agentId, "update_strategy", rules.toString());
                return new HttpModule.HttpCallResult(204, "");
            } catch (Exception e) {
                return new HttpModule.HttpCallResult(400, "{\"error\":\"Invalid BidRules payload\",\"code\":\"VALIDATION_ERROR\"}");
            }
        });
    }
}
