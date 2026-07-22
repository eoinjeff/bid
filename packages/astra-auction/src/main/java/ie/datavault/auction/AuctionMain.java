package ie.datavault.auction;

import com.astralanguage.astra.core.AgentRuntime;
import com.astralanguage.astra.core.AstraRuntime;
import ie.datavault.auction.config.AuctionConfig;
import ie.datavault.auction.modules.AuctionModule;
import ie.datavault.auction.modules.FipaAclModule;
import ie.datavault.auction.modules.HttpModule;
import ie.datavault.auction.resources.AuctionResource;
import ie.datavault.auction.resources.InboxResource;
import ie.datavault.auction.resources.StateResource;
import ie.datavault.auction.resources.StrategyResource;

import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.logging.Logger;

/**
 * Entry point for the DataVault MAMS Auction Service.
 *
 * <p>Starts the ASTRA runtime and launches {@code AuctioneerAgent.astra} as
 * the root agent. Per MAMS architecture (Collier et al., WWW '19), the
 * AuctioneerAgent then creates BidderAgents, a FraudAgent, and a
 * ResultAgent as child agents (see {@code astra-auction/README.md} for the
 * full topology and {@code src/main/astra/AuctioneerAgent.astra}'s
 * {@code +!start_server} plan stub).
 *
 * <p>The {@link HttpModule} (Netty4) is started before agent launch,
 * enforcing the 1-server-per-JVM policy — all agents share this server but
 * register their own resource paths against it. External interface: every
 * REST endpoint listed in the README lives on {@code AUCTION_PORT} (default
 * 8080); the exchange-service treats this entire JVM as a single black-box
 * microservice and never needs to know it contains agents.
 *
 * <h2>What's real here vs. what needs astra-core</h2>
 * Everything in {@code modules/} and {@code resources/} is fully
 * implemented Java. The one integration point this class cannot complete
 * without the real {@code astra-core} artifact (see pom.xml) is
 * {@link AstraRuntime#create()} and {@code runtime.launchAgent(...)} below
 * — those are the founder's BDI runtime bootstrap and are left as
 * documented calls against the assumed API rather than guessed at further.
 */
public final class AuctionMain {

    private static final Logger LOG = Logger.getLogger(AuctionMain.class.getName());

    public static void main(String[] args) throws Exception {
        AuctionConfig config = AuctionConfig.fromEnv();

        HttpModule httpModule = HttpModule.getInstance(config.auctionPort());
        AuctionModule auctionModule = new AuctionModule(config, httpModule);
        FipaAclModule fipaAclModule = new FipaAclModule(httpModule, Map.of(
                "AuctioneerAgent", true,
                "FraudAgent", true,
                "ResultAgent", true
                // BidderAgent_* ids are added here as insurers register via
                // seed-insurers.sh / POST /api/insurers/register — TODO once
                // dynamic agent spawning is implemented in AuctioneerAgent.astra.
        ));

        // TODO: astra-core bootstrap. AgentRuntime/AstraRuntime are not
        // locally resolvable in this scaffold (see pom.xml "Getting
        // astra-core"). This is the founder's integration point: instantiate
        // the real ASTRA runtime here.
        AgentRuntime runtime = AstraRuntime.create();
        auctionModule.setRuntime(runtime);
        fipaAclModule.setRuntime(runtime);

        runtime.registerModule("http", httpModule);
        runtime.registerModule("auction", auctionModule);
        runtime.registerModule("fipa", fipaAclModule);

        httpModule.start(runtime);

        // REST resources that answer synchronously from Java without BDI
        // reasoning — registered directly against HttpModule.
        InboxResource.register(httpModule, auctionModule, config);
        AuctionResource.register(httpModule, auctionModule);
        StateResource.register(httpModule, runtime);
        StrategyResource.register(httpModule, runtime);

        // Launches AuctioneerAgent.astra, whose +!start_server plan spawns
        // BidderAgent, FraudAgent, and ResultAgent instances per the MAMS
        // pattern.
        runtime.launchAgent("AuctioneerAgent", "src/main/astra/AuctioneerAgent.astra");

        LOG.info(() -> "DataVault MAMS Auction Service started on port " + config.auctionPort());

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            LOG.info("AuctionMain: shutting down");
            httpModule.shutdown();
        }));

        new CountDownLatch(1).await();
    }

    private AuctionMain() {
    }
}
