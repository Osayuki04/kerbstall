package com.plug.shared.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.plug.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

class CorsTest extends IntegrationTest {
    @Autowired MockMvc mvc;

    @Test
    void theWebDevServerIsAllowedOnAnyLocalPort() throws Exception {
        for (String origin : new String[] {"http://localhost:3000", "http://localhost:3001"}) {
            mvc.perform(options("/v1/public/categories").header("Origin", origin).header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", origin));
        }
    }

    @Test
    void anotherSiteIsNotAllowed() throws Exception {
        mvc.perform(options("/v1/public/categories").header("Origin", "https://evil.example").header("Access-Control-Request-Method", "GET"))
            .andExpect(status().isForbidden());
    }
}
