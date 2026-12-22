package com.plug.messaging.infra;

import com.fasterxml.jackson.databind.JsonNode;
import com.plug.messaging.app.EmailSender;
import com.plug.messaging.app.PushSender;
import com.plug.messaging.app.SmsProvider;
import com.plug.messaging.app.WhatsAppClient;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;

/** Live providers. Each is only created when the fake-messaging profile is off. */
@Configuration
@Profile("!fake-messaging")
public class RealChannels {

    static String digits(String e164) { return e164.startsWith("+") ? e164.substring(1) : e164; }

    static void require(String value, String key) {
        if (value == null || value.isBlank()) throw new IllegalStateException(key + " is not set; see docs/RUNBOOK.md");
    }

    // ---- Twilio (GB) ----

    public static final class TwilioSms implements SmsProvider {
        private final RestClient http;
        private final String sid;
        private final String from;

        public TwilioSms(String apiBase, String sid, String token, String from) {
            this.sid = sid;
            this.from = from;
            this.http = RestClient.builder().baseUrl(apiBase)
                .defaultHeaders(h -> h.setBasicAuth(sid == null ? "" : sid, token == null ? "" : token)).build();
        }

        @Override public String name() { return "twilio"; }

        @Override
        public String send(String to, String body) {
            require(sid, "TWILIO_ACCOUNT_SID");
            var form = new LinkedMultiValueMap<String, String>();
            form.add("To", to);
            form.add("From", from);
            form.add("Body", body);
            JsonNode res = http.post().uri("/2010-04-01/Accounts/{sid}/Messages.json", sid)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve().body(JsonNode.class);
            return res == null ? null : res.path("sid").asText(null);
        }
    }

    @Bean
    SmsProvider twilio(@Value("${plug.messaging.twilio.api-base}") String base, @Value("${plug.messaging.twilio.account-sid}") String sid,
                       @Value("${plug.messaging.twilio.auth-token}") String token, @Value("${plug.messaging.twilio.from}") String from) {
        return new TwilioSms(base, sid, token, from);
    }

    // ---- Termii (NG, GH) ----

    public static final class TermiiSms implements SmsProvider {
        private final RestClient http;
        private final String apiKey;
        private final String senderId;

        public TermiiSms(String apiBase, String apiKey, String senderId) {
            this.http = RestClient.builder().baseUrl(apiBase).build();
            this.apiKey = apiKey;
            this.senderId = senderId;
        }

        @Override public String name() { return "termii"; }

        @Override
        public String send(String to, String body) {
            require(apiKey, "TERMII_API_KEY");
            Map<String, Object> req = new LinkedHashMap<>();
            req.put("to", digits(to));
            req.put("from", senderId);
            req.put("sms", body);
            req.put("type", "plain");
            req.put("channel", "generic");
            req.put("api_key", apiKey);
            JsonNode res = http.post().uri("/api/sms/send").contentType(MediaType.APPLICATION_JSON).body(req).retrieve().body(JsonNode.class);
            return res == null ? null : res.path("message_id").asText(null);
        }
    }

    @Bean
    SmsProvider termii(@Value("${plug.messaging.termii.api-base}") String base, @Value("${plug.messaging.termii.api-key}") String key,
                       @Value("${plug.messaging.termii.sender-id}") String sender) {
        return new TermiiSms(base, key, sender);
    }

    // ---- Resend ----

    public static final class ResendEmail implements EmailSender {
        private final RestClient http;
        private final String apiKey;
        private final String from;

        public ResendEmail(String apiBase, String apiKey, String from) {
            this.http = RestClient.builder().baseUrl(apiBase).defaultHeader("Authorization", "Bearer " + apiKey).build();
            this.apiKey = apiKey;
            this.from = from;
        }

        @Override
        public String send(String to, String subject, String text, String html) {
            require(apiKey, "RESEND_API_KEY");
            Map<String, Object> req = Map.of("from", from, "to", List.of(to), "subject", subject, "text", text, "html", html);
            JsonNode res = http.post().uri("/emails").contentType(MediaType.APPLICATION_JSON).body(req).retrieve().body(JsonNode.class);
            return res == null ? null : res.path("id").asText(null);
        }
    }

    @Bean
    EmailSender resend(@Value("${plug.messaging.resend.api-base}") String base, @Value("${plug.messaging.resend.api-key}") String key,
                       @Value("${plug.messaging.resend.from}") String from) {
        return new ResendEmail(base, key, from);
    }

    // ---- Expo push ----

    public static final class ExpoPush implements PushSender {
        private final RestClient http;

        public ExpoPush(String apiBase, String accessToken) {
            var b = RestClient.builder().baseUrl(apiBase);
            if (accessToken != null && !accessToken.isBlank()) b.defaultHeader("Authorization", "Bearer " + accessToken);
            this.http = b.build();
        }

        @Override
        public Result send(List<String> tokens, String title, String body, Map<String, Object> data, String category) {
            List<Map<String, Object>> messages = new ArrayList<>();
            for (String t : tokens) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("to", t);
                m.put("title", title);
                m.put("body", body);
                m.put("data", data);
                m.put("sound", "default");
                if (category != null) m.put("categoryId", category);
                messages.add(m);
            }
            JsonNode res = http.post().uri("/--/api/v2/push/send").contentType(MediaType.APPLICATION_JSON).body(messages)
                .retrieve().body(JsonNode.class);
            List<String> invalid = new ArrayList<>();
            String first = null;
            JsonNode tickets = res == null ? null : res.path("data");
            for (int i = 0; tickets != null && i < tickets.size(); i++) {
                JsonNode t = tickets.get(i);
                if ("ok".equals(t.path("status").asText()) && first == null) first = t.path("id").asText(null);
                if ("DeviceNotRegistered".equals(t.path("details").path("error").asText()) && i < tokens.size()) invalid.add(tokens.get(i));
            }
            if (first == null && invalid.size() < tokens.size()) throw new IllegalStateException("Expo rejected the push");
            return new Result(first, invalid);
        }
    }

    @Bean
    PushSender expo(@Value("${plug.messaging.expo.api-base}") String base, @Value("${plug.messaging.expo.access-token}") String token) {
        return new ExpoPush(base, token);
    }

    // ---- WhatsApp Cloud API ----

    public static final class WhatsAppCloud implements WhatsAppClient {
        private final RestClient http;
        private final String token;
        private final String phoneNumberId;
        private final String appSecret;

        public WhatsAppCloud(String apiBase, String token, String phoneNumberId, String appSecret) {
            this.http = RestClient.builder().baseUrl(apiBase).defaultHeader("Authorization", "Bearer " + token).build();
            this.token = token;
            this.phoneNumberId = phoneNumberId;
            this.appSecret = appSecret;
        }

        @Override
        public String sendText(String to, String body) {
            return post(Map.of("messaging_product", "whatsapp", "to", digits(to), "type", "text", "text", Map.of("body", body)));
        }

        @Override
        public String sendTemplate(String to, String template, String language, List<String> params) {
            List<Map<String, Object>> p = params.stream().map(v -> Map.<String, Object>of("type", "text", "text", v)).toList();
            return post(Map.of("messaging_product", "whatsapp", "to", digits(to), "type", "template",
                "template", Map.of("name", template, "language", Map.of("code", language),
                    "components", List.of(Map.of("type", "body", "parameters", p)))));
        }

        private String post(Map<String, Object> body) {
            require(token, "WHATSAPP_TOKEN");
            JsonNode res = http.post().uri("/{id}/messages", phoneNumberId).contentType(MediaType.APPLICATION_JSON).body(body)
                .retrieve().body(JsonNode.class);
            return res == null ? null : res.path("messages").path(0).path("id").asText(null);
        }

        @Override
        public boolean verifySignature(String rawBody, String header) {
            if (appSecret == null || appSecret.isBlank() || header == null || !header.startsWith("sha256=")) return false;
            return MessageDigest.isEqual(hmac(appSecret, rawBody).getBytes(StandardCharsets.UTF_8),
                header.substring(7).getBytes(StandardCharsets.UTF_8));
        }
    }

    static String hmac(String secret, String body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Bean
    WhatsAppClient whatsapp(@Value("${plug.messaging.whatsapp.api-base}") String base, @Value("${plug.messaging.whatsapp.token}") String token,
                            @Value("${plug.messaging.whatsapp.phone-number-id}") String id, @Value("${plug.messaging.whatsapp.app-secret}") String secret) {
        return new WhatsAppCloud(base, token, id, secret);
    }
}
