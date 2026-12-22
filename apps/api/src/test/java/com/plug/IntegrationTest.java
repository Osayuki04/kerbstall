package com.plug;

import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

/**
 * Base for tests against real Postgres (PostGIS, btree_gist, pg_trgm) and Redis. The containers start once per
 * JVM and are shared by every test class; each test makes its own businesses, so tests do not depend on each other.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class IntegrationTest {
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
        DockerImageName.parse("postgis/postgis:16-3.4").asCompatibleSubstituteFor("postgres"))
        .withDatabaseName("plug").withUsername("plug").withPassword("plug")
        .withCopyFileToContainer(MountableFile.forHostPath(initScript()), "/docker-entrypoint-initdb.d/00-init.sql");

    static final GenericContainer<?> REDIS = new GenericContainer<>(DockerImageName.parse("redis:7.4-alpine")).withExposedPorts(6379);

    static {
        POSTGRES.start();
        REDIS.start();
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        r.add("spring.datasource.username", POSTGRES::getUsername);
        r.add("spring.datasource.password", POSTGRES::getPassword);
        r.add("spring.data.redis.url", () -> "redis://" + REDIS.getHost() + ":" + REDIS.getMappedPort(6379));
    }

    private static Path initScript() {
        for (Path p : new Path[] {Path.of("../../infra/docker/postgres-init.sql"), Path.of("infra/docker/postgres-init.sql")}) {
            if (Files.exists(p)) return p.toAbsolutePath();
        }
        throw new IllegalStateException("infra/docker/postgres-init.sql not found; run tests from apps/api");
    }
}
