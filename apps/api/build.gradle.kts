import org.springframework.boot.gradle.tasks.run.BootRun

plugins {
    java
    id("org.springframework.boot") version "3.5.16"
    id("io.spring.dependency-management") version "1.1.7"
    id("com.diffplug.spotless") version "7.2.1"
}

group = "com.plug"
version = "0.1.0"

java {
    toolchain { languageVersion = JavaLanguageVersion.of(21) }
}

repositories { mavenCentral() }

val testcontainersVersion = "1.21.4"

dependencyManagement {
    imports { mavenBom("org.testcontainers:testcontainers-bom:$testcontainersVersion") }
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-web")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    implementation("org.springframework.boot:spring-boot-starter-jdbc")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-oauth2-resource-server")
    implementation("org.springframework.boot:spring-boot-starter-actuator")
    implementation("org.springframework.boot:spring-boot-starter-data-redis")
    implementation("org.springframework.boot:spring-boot-starter-mail")
    implementation("org.flywaydb:flyway-core")
    implementation("org.flywaydb:flyway-database-postgresql")
    runtimeOnly("org.postgresql:postgresql")

    implementation("org.springdoc:springdoc-openapi-starter-webmvc-ui:2.8.17")
    implementation("com.github.kagkarlsson:db-scheduler-spring-boot-starter:16.5.0")
    implementation("com.bucket4j:bucket4j_jdk17-core:8.15.0")
    implementation("com.bucket4j:bucket4j_jdk17-lettuce:8.15.0")
    implementation("com.stripe:stripe-java:29.5.0")
    implementation("com.google.code.gson:gson")
    implementation("com.anthropic:anthropic-java:3.26.0")
    implementation("com.github.ben-manes.caffeine:caffeine")

    implementation("io.micrometer:micrometer-registry-prometheus")
    implementation("io.micrometer:micrometer-tracing-bridge-otel")
    implementation("io.opentelemetry:opentelemetry-exporter-otlp")
    implementation("io.sentry:sentry-spring-boot-starter-jakarta:8.29.0")
    implementation("io.sentry:sentry-logback:8.29.0")
    implementation("net.logstash.logback:logstash-logback-encoder:8.1")

    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.security:spring-security-test")
    testImplementation("org.springframework.boot:spring-boot-testcontainers")
    testImplementation("org.testcontainers:junit-jupiter")
    testImplementation("org.testcontainers:postgresql")
    testImplementation("net.jqwik:jqwik:1.9.3")
    testImplementation("com.tngtech.archunit:archunit-junit5:1.4.1")
    testImplementation("org.wiremock:wiremock-standalone:3.13.2")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.withType<JavaCompile> {
    options.compilerArgs.addAll(listOf("-parameters", "-Xlint:deprecation"))
    options.encoding = "UTF-8"
}

tasks.test {
    useJUnitPlatform { includeEngines("junit-jupiter", "jqwik"); excludeTags("openapi") }
    systemProperty("user.timezone", "UTC")
    maxHeapSize = "1g"
    testLogging { events("failed"); exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL }
}

tasks.named<BootRun>("bootRun") {
    systemProperty("spring.profiles.active", System.getenv("SPRING_PROFILES_ACTIVE") ?: "local")
}

// ./gradlew seed : loads the demo businesses into the local database.
tasks.register<JavaExec>("seed") {
    group = "application"
    description = "Load the demo businesses, customers and reviews into the configured database"
    classpath = sourceSets["main"].runtimeClasspath
    mainClass = "com.plug.PlugApplication"
    systemProperty("spring.profiles.active", "local,seed")
    // Any free port: the security setup needs the web layer, and the seed exits when it is done.
    systemProperty("server.port", "0")
    systemProperty("plug.seed.exit", "true")
    javaLauncher = javaToolchains.launcherFor { languageVersion = JavaLanguageVersion.of(21) }
}

// ./gradlew authKey : prints a new private key for AUTH_SIGNING_KEY (staging and production).
tasks.register<JavaExec>("authKey") {
    group = "application"
    description = "Print a new RS256 signing key (JWK) for AUTH_SIGNING_KEY"
    classpath = sourceSets["main"].runtimeClasspath
    mainClass = "com.plug.shared.security.NewSigningKey"
    javaLauncher = javaToolchains.launcherFor { languageVersion = JavaLanguageVersion.of(21) }
}

// Writes build/openapi.json from a running test context (used by the TS client generator and the CI OpenAPI diff).
tasks.register<Test>("exportOpenApi") {
    group = "documentation"
    useJUnitPlatform { includeTags("openapi") }
    testClassesDirs = sourceSets["test"].output.classesDirs
    classpath = sourceSets["test"].runtimeClasspath
    systemProperty("openapi.out", layout.projectDirectory.file("openapi.json").asFile.absolutePath)
}

spotless {
    java {
        target("src/**/*.java")
        removeUnusedImports()
        trimTrailingWhitespace()
        endWithNewline()
    }
}
