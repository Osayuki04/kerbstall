package com.plug.site.infra;

import com.fasterxml.jackson.databind.JsonNode;
import com.plug.site.app.DomainProvider;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatusCode;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** Cloudflare for SaaS: each custom domain is a custom hostname on Kerbstall's zone, pointed at the fallback origin. */
@Component
@Profile("!fake-domains")
public class CloudflareDomains implements DomainProvider {
    private final RestClient http;
    private final String zoneId;
    private final String token;
    private final String fallbackOrigin;

    public CloudflareDomains(@Value("${plug.domains.cloudflare.api-base}") String base,
                             @Value("${plug.domains.cloudflare.api-token}") String token,
                             @Value("${plug.domains.cloudflare.zone-id}") String zoneId,
                             @Value("${plug.domains.cloudflare.fallback-origin}") String fallbackOrigin) {
        this.zoneId = zoneId;
        this.token = token;
        this.fallbackOrigin = fallbackOrigin;
        this.http = RestClient.builder().baseUrl(base).defaultHeaders(h -> h.setBearerAuth(token == null ? "" : token))
            .defaultStatusHandler(HttpStatusCode::isError, (req, res) -> {
                throw new IllegalStateException("Cloudflare returned " + res.getStatusCode().value());
            }).build();
    }

    private void requireKeys() {
        if (token == null || token.isBlank() || zoneId == null || zoneId.isBlank()) {
            throw new IllegalStateException("CLOUDFLARE_API_TOKEN / CLOUDFLARE_ZONE_ID are not set; see docs/RUNBOOK.md");
        }
    }

    @Override
    public Hostname create(String hostname) {
        requireKeys();
        JsonNode res = http.post().uri("/zones/{zone}/custom_hostnames", zoneId)
            .body(Map.of("hostname", hostname, "ssl", Map.of("method", "txt", "type", "dv", "settings", Map.of("min_tls_version", "1.2"))))
            .retrieve().body(JsonNode.class);
        return parse(res.path("result"));
    }

    @Override
    public Hostname get(String id) {
        requireKeys();
        return parse(http.get().uri("/zones/{zone}/custom_hostnames/{id}", zoneId, id).retrieve().body(JsonNode.class).path("result"));
    }

    @Override
    public void delete(String id) {
        requireKeys();
        http.delete().uri("/zones/{zone}/custom_hostnames/{id}", zoneId, id).retrieve().toBodilessEntity();
    }

    Hostname parse(JsonNode r) {
        String hostname = r.path("hostname").asText();
        List<DnsRecord> records = new ArrayList<>();
        records.add(new DnsRecord("CNAME", hostname, fallbackOrigin, "Points your domain at Kerbstall"));
        JsonNode own = r.path("ownership_verification");
        if (own.hasNonNull("name")) records.add(new DnsRecord("TXT", own.path("name").asText(), own.path("value").asText(), "Proves you own the domain"));
        for (JsonNode v : r.path("ssl").path("validation_records")) {
            if (v.hasNonNull("txt_name")) records.add(new DnsRecord("TXT", v.path("txt_name").asText(), v.path("txt_value").asText(), "Lets us issue the certificate"));
        }
        String hostStatus = r.path("status").asText("pending");
        String sslStatus = r.path("ssl").path("status").asText("pending_validation");
        String status;
        String error = null;
        if ("active".equals(hostStatus) && "active".equals(sslStatus)) {
            status = "active";
        } else if (hostStatus.contains("blocked") || hostStatus.contains("moved") || hostStatus.contains("deleted")
                   || sslStatus.contains("timed_out") || sslStatus.contains("deleted")) {
            status = "failed";
            error = "Cloudflare: " + hostStatus + " / " + sslStatus;
        } else {
            status = "pending";
            JsonNode errs = r.path("verification_errors");
            if (errs.isArray() && !errs.isEmpty()) error = errs.get(0).asText();
        }
        return new Hostname(r.path("id").asText(), hostname, status, records, error);
    }
}
