package com.plug.messaging.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.messaging.app.InboxService;
import com.plug.messaging.app.WhatsAppClient;
import io.swagger.v3.oas.annotations.Hidden;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Meta's webhook for the WhatsApp Cloud API: the GET handshake and signed POSTs with messages and receipts. */
@Hidden
@RestController
public class WhatsAppWebhookController {
    private static final Logger log = LoggerFactory.getLogger(WhatsAppWebhookController.class);

    private final InboxService inbox;
    private final WhatsAppClient whatsapp;
    private final ObjectMapper mapper;
    private final String verifyToken;

    public WhatsAppWebhookController(InboxService inbox, WhatsAppClient whatsapp, ObjectMapper mapper,
                                     @Value("${plug.messaging.whatsapp.verify-token}") String verifyToken) {
        this.inbox = inbox;
        this.whatsapp = whatsapp;
        this.mapper = mapper;
        this.verifyToken = verifyToken;
    }

    @GetMapping("/v1/webhooks/whatsapp")
    public ResponseEntity<String> verify(@RequestParam("hub.mode") String mode, @RequestParam("hub.verify_token") String token,
                                         @RequestParam("hub.challenge") String challenge) {
        if ("subscribe".equals(mode) && verifyToken.equals(token)) return ResponseEntity.ok(challenge);
        return ResponseEntity.status(403).build();
    }

    @PostMapping("/v1/webhooks/whatsapp")
    public ResponseEntity<Void> receive(@RequestBody String body,
                                        @RequestHeader(value = "X-Hub-Signature-256", required = false) String signature) throws Exception {
        if (!whatsapp.verifySignature(body, signature)) return ResponseEntity.status(401).build();
        JsonNode root = mapper.readTree(body);
        for (JsonNode entry : root.path("entry")) {
            for (JsonNode change : entry.path("changes")) {
                JsonNode value = change.path("value");
                String name = value.path("contacts").path(0).path("profile").path("name").asText(null);
                for (JsonNode m : value.path("messages")) {
                    String text = switch (m.path("type").asText()) {
                        case "text" -> m.path("text").path("body").asText(null);
                        case "button" -> m.path("button").path("text").asText(null);
                        case "interactive" -> m.path("interactive").path("button_reply").path("title").asText(null);
                        default -> null;
                    };
                    Instant at = m.hasNonNull("timestamp") ? Instant.ofEpochSecond(m.path("timestamp").asLong()) : null;
                    inbox.receiveWhatsApp(m.path("from").asText(), name, text, m.path("id").asText(), at);
                }
                for (JsonNode s : value.path("statuses")) inbox.whatsAppStatus(s.path("id").asText(), s.path("status").asText());
            }
        }
        // Meta retries anything that is not a 200, so errors above surface as 500 and are retried.
        log.debug("WhatsApp webhook processed");
        return ResponseEntity.ok().build();
    }
}
