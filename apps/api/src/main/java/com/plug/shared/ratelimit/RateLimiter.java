package com.plug.shared.ratelimit;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.BucketConfiguration;
import io.github.bucket4j.ConsumptionProbe;
import io.github.bucket4j.distributed.ExpirationAfterWriteStrategy;
import io.github.bucket4j.distributed.proxy.ProxyManager;
import io.github.bucket4j.redis.lettuce.Bucket4jLettuce;
import io.lettuce.core.RedisClient;
import io.lettuce.core.api.StatefulRedisConnection;
import io.lettuce.core.codec.ByteArrayCodec;
import io.lettuce.core.codec.RedisCodec;
import io.lettuce.core.codec.StringCodec;
import jakarta.annotation.PreDestroy;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Token buckets stored in Redis (Bucket4j), shared by every API instance. */
@Component
public class RateLimiter {

    /** @param perIp count by address even when signed in (sign-in and reset, where the caller is not yet known) */
    public record Limit(String name, long capacity, Duration period, boolean perIp) {
        Limit(String name, long capacity, Duration period) { this(name, capacity, period, false); }
    }

    public static final Limit SIGN_IN = new Limit("sign-in", 10, Duration.ofMinutes(10), true);
    public static final Limit PASSWORD_RESET = new Limit("password-reset", 5, Duration.ofMinutes(10), true);
    public static final Limit REFRESH = new Limit("refresh", 60, Duration.ofMinutes(10), true);
    /** Sending a text or email code costs money; guessing one must stay slow. */
    public static final Limit CODE = new Limit("code", 5, Duration.ofMinutes(10));
    public static final Limit CODE_CHECK = new Limit("code-check", 10, Duration.ofMinutes(10));
    public static final Limit SEARCH = new Limit("search", 60, Duration.ofMinutes(1));
    public static final Limit CHECKOUT = new Limit("checkout", 20, Duration.ofMinutes(1));
    public static final Limit ASSISTANT = new Limit("assistant", 10, Duration.ofMinutes(1));
    public static final Limit UPLOAD = new Limit("upload", 30, Duration.ofMinutes(10));
    /** Contact forms and sign-ups on sites, per visitor address. */
    public static final Limit OAUTH_REGISTER = new Limit("oauth-register", 20, Duration.ofHours(1), true);
    public static final Limit OAUTH_TOKEN = new Limit("oauth-token", 60, Duration.ofMinutes(10), true);
    public static final Limit MCP = new Limit("mcp", 120, Duration.ofMinutes(1), true);
    public static final Limit SITE_FORM = new Limit("site-form", 5, Duration.ofMinutes(10), true);

    private final RedisClient client;
    private final StatefulRedisConnection<String, byte[]> connection;
    private final ProxyManager<String> proxy;

    public RateLimiter(@Value("${spring.data.redis.url}") String redisUrl) {
        this.client = RedisClient.create(redisUrl);
        this.connection = client.connect(RedisCodec.of(StringCodec.UTF8, ByteArrayCodec.INSTANCE));
        this.proxy = Bucket4jLettuce.casBasedBuilder(connection)
            .expirationAfterWrite(ExpirationAfterWriteStrategy.basedOnTimeForRefillingBucketUpToMax(Duration.ofMinutes(10)))
            .build();
    }

    /** @return seconds to wait, or 0 when the call is allowed. */
    public long tryConsume(Limit limit, String subject) {
        BucketConfiguration cfg = BucketConfiguration.builder()
            .addLimit(Bandwidth.builder().capacity(limit.capacity()).refillGreedy(limit.capacity(), limit.period()).build())
            .build();
        ConsumptionProbe probe = proxy.builder().build("rl:" + limit.name() + ":" + subject, () -> cfg).tryConsumeAndReturnRemaining(1);
        return probe.isConsumed() ? 0 : Math.max(1, Duration.ofNanos(probe.getNanosToWaitForRefill()).toSeconds());
    }

    @PreDestroy
    void close() {
        connection.close();
        client.shutdown();
    }
}
