package com.plug.messaging.infra;

import com.github.kagkarlsson.scheduler.task.helper.RecurringTask;
import com.github.kagkarlsson.scheduler.task.helper.Tasks;
import com.github.kagkarlsson.scheduler.task.schedule.Daily;
import com.github.kagkarlsson.scheduler.task.schedule.FixedDelay;
import com.plug.messaging.app.MessagingEventHandlers;
import com.plug.messaging.app.Notifier;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.LocalTime;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

@Configuration
class MessagingJobs {

    /** Sends delayed messages once they are due (reminders, abandoned-booking nudges, review requests) and retries. */
    @Bean
    RecurringTask<Void> notificationDispatcher(Notifier notifier, MeterRegistry metrics) {
        return Tasks.recurring("notification-dispatcher", FixedDelay.ofSeconds(30))
            .execute((i, c) -> metrics.counter("plug.notifications.dispatched").increment(notifier.dispatchDue()));
    }

    /** Rebook nudges go out mid-morning UK time. */
    @Bean
    RecurringTask<Void> rebookReminders(MessagingEventHandlers handlers) {
        return Tasks.recurring("rebook-reminders", new Daily(ZoneId.of("Europe/London"), LocalTime.of(10, 30)))
            .execute((i, c) -> handlers.rebookReminders());
    }

    /** Keep 90 days of sent and skipped log rows; the feed keeps 180 days. */
    @Bean
    RecurringTask<Void> notificationCleanup(JdbcClient jdbc) {
        return Tasks.recurring("notification-cleanup", new Daily(ZoneId.of("UTC"), LocalTime.of(3, 15))).execute((i, c) -> {
            jdbc.sql("DELETE FROM notification_log WHERE status <> 'queued' AND created_at < now() - interval '90 days'").update();
            jdbc.sql("DELETE FROM notification WHERE created_at < now() - interval '180 days'").update();
        });
    }
}
