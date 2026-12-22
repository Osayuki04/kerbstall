package com.plug.marketplace.infra;

import com.github.kagkarlsson.scheduler.task.helper.RecurringTask;
import com.github.kagkarlsson.scheduler.task.helper.Tasks;
import com.github.kagkarlsson.scheduler.task.schedule.FixedDelay;
import com.plug.marketplace.app.SearchService;
import com.plug.shared.events.Events;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** Keeps search_index fresh: every five minutes, and soon after a business goes live or changes. */
@Configuration
class SearchIndexJobs {
    private static final Logger log = LoggerFactory.getLogger(SearchIndexJobs.class);
    private final SearchService search;
    private final AtomicBoolean refreshing = new AtomicBoolean();

    SearchIndexJobs(SearchService search) { this.search = search; }

    @Bean
    RecurringTask<Void> searchIndexRefresh() {
        return Tasks.recurring("search-index-refresh", FixedDelay.ofMinutes(5)).execute((i, c) -> search.refresh());
    }

    private void refreshSoon() {
        if (!refreshing.compareAndSet(false, true)) return; // one refresh at a time is enough
        Thread.ofVirtual().name("search-refresh").start(() -> {
            try {
                search.refresh();
            } catch (RuntimeException e) {
                log.warn("search_index refresh failed: {}", e.getClass().getSimpleName());
            } finally {
                refreshing.set(false);
            }
        });
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    void on(Events.BusinessWentLive e) { refreshSoon(); }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    void on(Events.BusinessChanged e) { refreshSoon(); }
}
