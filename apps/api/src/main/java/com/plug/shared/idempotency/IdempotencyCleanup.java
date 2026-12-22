package com.plug.shared.idempotency;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Purges idempotency keys older than 24 hours. Safe to run on every instance at once. */
@Component
class IdempotencyCleanup {
    private final JdbcClient jdbc;

    IdempotencyCleanup(JdbcClient jdbc) { this.jdbc = jdbc; }

    @Scheduled(fixedDelayString = "PT1H", initialDelayString = "PT5M")
    void purge() {
        jdbc.sql("DELETE FROM idempotency_key WHERE expires_at < now()").update();
    }
}
