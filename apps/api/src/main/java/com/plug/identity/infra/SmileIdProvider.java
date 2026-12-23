package com.plug.identity.infra;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.identity.app.IdentityCheckProvider;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Smile ID for Nigeria and Ghana (document verification with selfie). The app opens Kerbstall's web page that hosts
 * Smile ID's web SDK with the token issued here; Smile ID posts the result to our callback.
 */
@Component
@Profile("!fake-identity")
class SmileIdProvider implements IdentityCheckProvider {
    static final Set<String> APPROVED = Set.of("0810", "0820", "1012", "1210", "1220");
    static final Set<String> REJECTED = Set.of("0811", "0812", "0814", "0815", "0821", "1013", "1213", "1214");

    private final String partnerId;
    private final String apiKey;
    private final String publicApiUrl;
    private final String webUrl;
    private final RestClient http;
    private final ObjectMapper mapper;

    SmileIdProvider(@Value("${plug.identity.smile-id.partner-id}") String partnerId,
                    @Value("${plug.identity.smile-id.api-key}") String apiKey,
                    @Value("${plug.identity.smile-id.api-base}") String apiBase,
                    @Value("${plug.public-api-url}") String publicApiUrl,
                    @Value("${plug.public-web-url}") String webUrl,
                    ObjectMapper mapper) {
        this.partnerId = partnerId;
        this.apiKey = apiKey;
        this.publicApiUrl = publicApiUrl;
        this.webUrl = webUrl;
        this.http = RestClient.builder().baseUrl(apiBase).build();
        this.mapper = mapper;
    }

    @Override public String name() { return "smile_id"; }

    String signature(String timestamp) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(apiKey.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            mac.update(timestamp.getBytes(StandardCharsets.UTF_8));
            mac.update(partnerId.getBytes(StandardCharsets.UTF_8));
            mac.update("sid_request".getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(mac.doFinal());
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Override
    public Session start(UUID userId, UUID businessId, String country, String returnUrl) {
        String jobId = "plug-" + UUID.randomUUID();
        String ts = Instant.now().toString();
        JsonNode res = http.post().uri("/v1/token").contentType(MediaType.APPLICATION_JSON).body(Map.of(
                "partner_id", partnerId,
                "user_id", userId.toString(),
                "job_id", jobId,
                "product", "doc_verification",
                "callback_url", publicApiUrl + "/v1/webhooks/smile-id",
                "timestamp", ts,
                "signature", signature(ts)))
            .retrieve().body(JsonNode.class);
        String token = res.path("token").asText();
        String url = webUrl + "/verify/smile-id?token=" + token + "&job=" + jobId + "&country=" + country
            + "&return=" + java.net.URLEncoder.encode(returnUrl, StandardCharsets.UTF_8);
        return new Session(jobId, url, token);
    }

    @Override
    public Optional<Result> parseWebhook(String rawBody, Map<String, String> headers) {
        try {
            JsonNode body = mapper.readTree(rawBody);
            String ts = body.path("timestamp").asText();
            String sig = body.path("signature").asText();
            if (!MessageDigest.isEqual(signature(ts).getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8))) {
                throw new SecurityException("bad Smile ID signature");
            }
            String jobId = body.path("PartnerParams").path("job_id").asText();
            String code = body.path("ResultCode").asText();
            Outcome outcome = APPROVED.contains(code) ? Outcome.approved
                : REJECTED.contains(code) ? Outcome.rejected : Outcome.needs_info;
            return Optional.of(new Result(jobId, outcome, body.path("ResultText").asText(null)));
        } catch (SecurityException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("unreadable Smile ID callback", e);
        }
    }
}
