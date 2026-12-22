package com.plug.shared.security;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("plug.security")
public record PlugSecurityProperties(String jwksUrl, String issuer, List<String> corsOrigins) {}
