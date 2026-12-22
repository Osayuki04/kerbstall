package com.plug.site.infra;

import com.github.kagkarlsson.scheduler.task.helper.RecurringTask;
import com.github.kagkarlsson.scheduler.task.helper.Tasks;
import com.github.kagkarlsson.scheduler.task.schedule.FixedDelay;
import com.plug.shared.events.Events;
import com.plug.site.app.SiteService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** Custom-domain polling: pending domains are re-checked with Cloudflare every couple of minutes until active or failed. */
@Configuration
class SiteJobs {
    private final SiteService sites;

    SiteJobs(SiteService sites) { this.sites = sites; }

    @Bean
    RecurringTask<Void> customDomainPoll() {
        return Tasks.recurring("custom-domain-poll", FixedDelay.ofMinutes(1)).execute((i, c) -> sites.pollPending());
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    void on(Events.PlanChanged e) { sites.planChanged(e.businessId(), e.plan()); }
}
