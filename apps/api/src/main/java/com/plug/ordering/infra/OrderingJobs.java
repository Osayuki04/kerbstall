package com.plug.ordering.infra;

import com.github.kagkarlsson.scheduler.task.helper.RecurringTask;
import com.github.kagkarlsson.scheduler.task.helper.Tasks;
import com.github.kagkarlsson.scheduler.task.schedule.FixedDelay;
import com.plug.ordering.app.DropService;
import com.plug.ordering.app.OrderService;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class OrderingJobs {

    /** Unpaid orders after 15 minutes: cancelled, plates and slot places released. */
    @Bean
    RecurringTask<Void> orderExpiryTask(OrderService orders, MeterRegistry metrics) {
        return Tasks.recurring("order-payment-expiry", FixedDelay.ofSeconds(30))
            .execute((i, c) -> metrics.counter("plug.orders.expired").increment(orders.expireUnpaid()));
    }

    @Bean
    RecurringTask<Void> orderAutoCompleteTask(OrderService orders) {
        return Tasks.recurring("order-auto-complete", FixedDelay.ofMinutes(30)).execute((i, c) -> orders.autoComplete());
    }

    @Bean
    RecurringTask<Void> dropCloseTask(DropService drops) {
        return Tasks.recurring("drop-close", FixedDelay.ofMinutes(5)).execute((i, c) -> drops.closeFinished());
    }
}
