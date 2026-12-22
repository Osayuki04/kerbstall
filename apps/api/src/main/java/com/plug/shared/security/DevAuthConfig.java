package com.plug.shared.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Profile;
import org.springframework.security.oauth2.jwt.JwtDecoder;

@Configuration
@Profile("dev-auth")
class DevAuthConfig {
    @Bean
    @Primary
    JwtDecoder devJwtDecoder(DevAuth devAuth) { return devAuth.decoder(); }
}
