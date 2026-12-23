package com.plug.shared.web;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.swagger.v3.core.jackson.ModelResolver;
import io.swagger.v3.core.jackson.TypeNameResolver;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** OpenAPI document served at /v3/api-docs and exported to packages/api-client. */
@Configuration
public class OpenApiConfig {

    /** Nested records are named after their enclosing class ("BookingViewsPersonRef"), so equal simple names never collide. */
    static final class NestedNames extends TypeNameResolver {
        @Override
        protected String getNameOfClass(Class<?> cls) {
            Class<?> outer = cls.getEnclosingClass();
            return outer == null ? super.getNameOfClass(cls) : outer.getSimpleName() + cls.getSimpleName();
        }
    }

    @Bean
    ModelResolver modelResolver(ObjectMapper mapper) {
        return new ModelResolver(mapper, new NestedNames());
    }

    @Bean
    OpenAPI plugOpenApi(@Value("${plug.public-api-url}") String api) {
        return new OpenAPI()
            .info(new Info().title("Kerbstall API").version("v1")
                .description("Bookings, orders, payments and messaging for small local businesses. Errors are RFC 7807 problem "
                    + "details; lists use cursor pagination; send Idempotency-Key on POSTs that take money."))
            .addServersItem(new Server().url(api))
            .components(new Components().addSecuritySchemes("supabase", new SecurityScheme()
                .type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")
                .description("Supabase Auth access token (dev: POST /v1/dev/auth/otp with code 000000)")))
            .addSecurityItem(new SecurityRequirement().addList("supabase"));
    }
}
