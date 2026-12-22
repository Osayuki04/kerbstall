package com.plug.booking.app;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/**
 * Short-lived slot holds in Redis: {@code hold:{staff}:{start}} with a 10-minute TTL. A fast first gate so parallel
 * requests for the same slot fail quickly; the database exclusion constraint is still the source of truth.
 */
@Component
public class SlotHolds {
    private final StringRedisTemplate redis;

    public SlotHolds(StringRedisTemplate redis) { this.redis = redis; }

    static String key(UUID staffId, Instant start) { return "hold:" + staffId + ":" + start.getEpochSecond(); }

    public boolean tryHold(UUID staffId, Instant start, String owner, Duration ttl) {
        return Boolean.TRUE.equals(redis.opsForValue().setIfAbsent(key(staffId, start), owner, ttl));
    }

    public void release(UUID staffId, Instant start) { redis.delete(key(staffId, start)); }
}
