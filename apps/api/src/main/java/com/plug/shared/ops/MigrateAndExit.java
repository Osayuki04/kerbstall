package com.plug.shared.ops;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** With the "migrate" profile Flyway has already run while the context started; stop here with exit code 0. */
@Component
@Profile("migrate")
class MigrateAndExit implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(MigrateAndExit.class);
    private final ApplicationContext context;

    MigrateAndExit(ApplicationContext context) { this.context = context; }

    @Override
    public void run(ApplicationArguments args) {
        log.info("Migrations applied; exiting");
        System.exit(SpringApplication.exit(context, () -> 0));
    }
}
