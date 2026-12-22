package com.plug.booking.infra;

import com.github.kagkarlsson.scheduler.task.helper.RecurringTask;
import com.github.kagkarlsson.scheduler.task.helper.Tasks;
import com.github.kagkarlsson.scheduler.task.schedule.FixedDelay;
import com.plug.booking.app.BookingService;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Postgres-backed recurring jobs (db-scheduler): they survive restarts and run on one instance at a time. */
@Configuration
class BookingJobs {

    @Bean
    RecurringTask<Void> holdExpiryTask(BookingService bookings, MeterRegistry metrics) {
        return Tasks.recurring("booking-hold-expiry", FixedDelay.ofSeconds(30))
            .execute((instance, ctx) -> {
                int n = bookings.expireHolds();
                metrics.counter("plug.bookings.holds_expired").increment(n);
            });
    }

    @Bean
    RecurringTask<Void> autoCompleteTask(BookingService bookings) {
        return Tasks.recurring("booking-auto-complete", FixedDelay.ofMinutes(10))
            .execute((instance, ctx) -> bookings.autoComplete());
    }
}
