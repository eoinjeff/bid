package ie.datavault.auction.modules;

import com.astralanguage.astra.core.ASTRAModule;
import com.astralanguage.astra.core.AgentRuntime;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.logging.Level;
import java.util.logging.Logger;

/**
 * Bridges FIPA-ACL inter-agent communication to JSON/HTTP.
 *
 * <p>Within the JVM, agents communicate via FIPA-ACL messages dispatched
 * through {@link AgentRuntime#fireEvent}. This module serialises FIPA-ACL to
 * JSON for external REST communication (e.g. delivering a {@code cfp} to a
 * BidderAgent that only exists as a remote MAMS microservice) and
 * deserialises incoming JSON back to a FIPA-ACL-shaped event for internal
 * delivery.
 *
 * <h2>Performatives used in DataVault</h2>
 * <ul>
 *   <li>{@code cfp} (call-for-proposals) — auctioneer to bidders: "here is an RFQ".</li>
 *   <li>{@code propose} — bidder to auctioneer: "here is my bid".</li>
 *   <li>{@code accept-proposal} — auctioneer to winner: "you won".</li>
 *   <li>{@code reject-proposal} — auctioneer to losers: "you did not win this round".</li>
 *   <li>{@code inform} — result-agent to exchange-service: "here are ranked results".</li>
 * </ul>
 *
 * <h2>ASTRA actions exposed</h2>
 * <ul>
 *   <li>{@code fipa.send(+Performative, +ReceiverAgentId, +ContentJson)} — delivers a
 *       FIPA-ACL message to an agent within the JVM, or via HTTP if the receiver is
 *       a remote MAMS microservice.</li>
 *   <li>{@code fipa.broadcast(+Performative, +ReceiverList, +ContentJson)} — sends to
 *       multiple receivers concurrently.</li>
 * </ul>
 *
 * <h2>ASTRA events generated</h2>
 * <ul>
 *   <li>{@code +fipa_message(Performative, SenderId, Content)} — fires on the
 *       receiving agent when a FIPA-ACL message arrives, whether from an in-JVM
 *       agent or deserialised from an inbound HTTP request.</li>
 * </ul>
 */
public class FipaAclModule extends ASTRAModule {

    private static final Logger LOG = Logger.getLogger(FipaAclModule.class.getName());
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final HttpModule httpModule;
    private AgentRuntime runtime;

    /** Registered in-JVM agent ids — sending to one of these is a local {@code fireEvent}, not HTTP. */
    private final Map<String, Boolean> localAgents;

    public FipaAclModule(HttpModule httpModule, Map<String, Boolean> localAgents) {
        this.httpModule = httpModule;
        this.localAgents = localAgents;
    }

    public void setRuntime(AgentRuntime runtime) {
        this.runtime = runtime;
    }

    /** ASTRA action: fipa.send/3 */
    public CompletableFuture<Void> send(String performative, String receiverAgentId, Object content) {
        if (Boolean.TRUE.equals(localAgents.get(receiverAgentId))) {
            deliverLocally(performative, receiverAgentId, content);
            return CompletableFuture.completedFuture(null);
        }
        return deliverRemote(performative, receiverAgentId, content);
    }

    /** ASTRA action: fipa.broadcast/3 */
    public CompletableFuture<Void> broadcast(String performative, List<String> receiverAgentIds, Object content) {
        List<CompletableFuture<Void>> futures = receiverAgentIds.stream()
                .map(receiver -> send(performative, receiver, content))
                .toList();
        return CompletableFuture.allOf(futures.toArray(new CompletableFuture[0]));
    }

    private void deliverLocally(String performative, String receiverAgentId, Object content) {
        if (runtime == null) {
            LOG.warning(() -> "FipaAclModule: cannot deliver locally to " + receiverAgentId + " — runtime not set");
            return;
        }
        runtime.fireEvent(receiverAgentId, "fipa_message", performative, receiverAgentId, content);
    }

    private CompletableFuture<Void> deliverRemote(String performative, String receiverInboxUrl, Object content) {
        try {
            String envelope = MAPPER.writeValueAsString(Map.of(
                    "performative", performative,
                    "content", content));
            return httpModule.post(receiverInboxUrl, envelope).thenAccept(result -> {
                if (result.statusCode() >= 400) {
                    LOG.warning(() -> "FipaAclModule: remote delivery of " + performative + " to " + receiverInboxUrl
                            + " returned " + result.statusCode());
                }
            });
        } catch (Exception e) {
            LOG.log(Level.WARNING, "FipaAclModule: failed to serialise FIPA-ACL envelope", e);
            return CompletableFuture.failedFuture(e);
        }
    }
}
