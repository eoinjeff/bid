package ie.datavault.auction.config;

import java.util.Optional;

/**
 * Environment-driven configuration for the auction service, loaded once at
 * startup and validated fail-fast (matching the same "no hardcoded config"
 * standard applied across the TypeScript and Python services in this
 * monorepo).
 */
public final class AuctionConfig {

    private final int auctionPort;
    private final String exchangeCallbackUrl;
    private final String bidCallbackUrl;
    private final String redisUrl;
    private final String logLevel;

    private AuctionConfig(int auctionPort, String exchangeCallbackUrl, String bidCallbackUrl, String redisUrl, String logLevel) {
        this.auctionPort = auctionPort;
        this.exchangeCallbackUrl = exchangeCallbackUrl;
        this.bidCallbackUrl = bidCallbackUrl;
        this.redisUrl = redisUrl;
        this.logLevel = logLevel;
    }

    /**
     * Loads configuration from environment variables.
     *
     * @throws IllegalStateException if a required variable is missing.
     */
    public static AuctionConfig fromEnv() {
        int port = Integer.parseInt(getEnvOrDefault("AUCTION_PORT", "8080"));
        String exchangeCallback = requireEnv("EXCHANGE_CALLBACK_URL");
        String bidCallback = requireEnv("BID_CALLBACK_URL");
        String redis = requireEnv("REDIS_URL");
        String logLevel = getEnvOrDefault("LOG_LEVEL", "INFO");
        return new AuctionConfig(port, exchangeCallback, bidCallback, redis, logLevel);
    }

    private static String requireEnv(String key) {
        return Optional.ofNullable(System.getenv(key))
                .filter(v -> !v.isBlank())
                .orElseThrow(() -> new IllegalStateException("Missing required environment variable: " + key));
    }

    private static String getEnvOrDefault(String key, String fallback) {
        String value = System.getenv(key);
        return (value == null || value.isBlank()) ? fallback : value;
    }

    /** Test-only factory that bypasses environment loading — see the `test/` package. */
    public static AuctionConfig forTest(int port, String redisUrl) {
        return new AuctionConfig(port, "http://localhost:9999/webhooks/auction-complete", "http://localhost:9999/webhooks/bid-received", redisUrl, "DEBUG");
    }

    public int auctionPort() {
        return auctionPort;
    }

    public String exchangeCallbackUrl() {
        return exchangeCallbackUrl;
    }

    public String bidCallbackUrl() {
        return bidCallbackUrl;
    }

    public String redisUrl() {
        return redisUrl;
    }

    public String logLevel() {
        return logLevel;
    }
}
