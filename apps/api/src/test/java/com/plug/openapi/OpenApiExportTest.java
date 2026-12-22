package com.plug.openapi;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.plug.IntegrationTest;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

/** ./gradlew exportOpenApi : writes apps/api/openapi.json, from which packages/api-client generates its types. */
@Tag("openapi")
class OpenApiExportTest extends IntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;

    @Test
    void export() throws Exception {
        String body = mvc.perform(get("/v3/api-docs")).andReturn().getResponse().getContentAsString();
        JsonNode doc = mapper.readTree(body);
        assertThat(doc.path("paths").size()).isGreaterThan(100);
        assertThat(doc.path("paths").has("/v1/public/search")).isTrue();
        String out = System.getProperty("openapi.out", "openapi.json");
        Files.writeString(Path.of(out), mapper.copy().enable(SerializationFeature.INDENT_OUTPUT)
            .configure(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS, true).writeValueAsString(mapper.treeToValue(doc, Object.class)) + "\n");
    }
}
