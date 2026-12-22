package com.plug.assistant.infra;

import com.github.kagkarlsson.scheduler.task.helper.RecurringTask;
import com.github.kagkarlsson.scheduler.task.helper.Tasks;
import com.github.kagkarlsson.scheduler.task.schedule.Schedules;
import com.plug.assistant.app.AssistantService;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Weekly round-up, written early on Monday (UK time) so it is waiting when owners open the app. */
@Configuration
class AssistantJobs {
    private final AssistantService assistant;

    AssistantJobs(AssistantService assistant) { this.assistant = assistant; }

    @Bean
    RecurringTask<Void> weeklySummaries() {
        return Tasks.recurring("assistant-weekly-summaries", Schedules.cron("0 0 6 * * MON", ZoneId.of("Europe/London")))
            .execute((i, c) -> assistant.generateAllWeekly());
    }
}
