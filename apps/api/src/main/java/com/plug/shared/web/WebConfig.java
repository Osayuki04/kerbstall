package com.plug.shared.web;

import java.time.Clock;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.filter.ShallowEtagHeaderFilter;

@Configuration
public class WebConfig {

    /** ETags on public site and business pages, so the web app and CDN can revalidate cheaply. */
    @Bean
    FilterRegistrationBean<ShallowEtagHeaderFilter> etagFilter() {
        FilterRegistrationBean<ShallowEtagHeaderFilter> reg = new FilterRegistrationBean<>(new ShallowEtagHeaderFilter());
        reg.addUrlPatterns("/v1/businesses/*", "/v1/sites/*", "/v1/s/*", "/v1/public/*");
        reg.setName("etagFilter");
        return reg;
    }

    @Bean
    Clock clock() { return Clock.systemUTC(); }
}
