package com.plug.messaging.infra;

import com.plug.messaging.app.EmailSender;
import com.plug.messaging.app.PushSender;
import com.plug.messaging.app.SmsProvider;
import com.plug.messaging.app.WhatsAppClient;
import com.plug.shared.security.Pii;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;

/**
 * Local and test messaging ("fake-messaging"): texts, pushes and WhatsApp messages are kept in {@link FakeOutbox}
 * (see /v1/dev/messages); email really goes out over SMTP to Mailpit (http://localhost:8025).
 */
@Configuration
@Profile("fake-messaging")
public class FakeChannels {
    private static final Logger log = LoggerFactory.getLogger(FakeChannels.class);

    public record Sent(String channel, String to, String title, String body, Instant at) {}

    /** Everything "sent" since start-up, newest last. */
    public static final class FakeOutbox {
        private final List<Sent> sent = Collections.synchronizedList(new ArrayList<>());

        void add(Sent s) {
            sent.add(s);
            if (sent.size() > 1000) sent.removeFirst();
            log.info("[fake-{}] to {}: {}", s.channel(), s.channel().equals("email") ? Pii.maskEmail(s.to()) : Pii.maskPhone(s.to()), s.title());
        }

        public List<Sent> all() { synchronized (sent) { return List.copyOf(sent); } }

        public List<Sent> to(String recipient) { return all().stream().filter(s -> recipient.equals(s.to())).toList(); }

        public void clear() { sent.clear(); }
    }

    @Bean FakeOutbox fakeOutbox() { return new FakeOutbox(); }

    private static SmsProvider sms(String name, FakeOutbox box) {
        return new SmsProvider() {
            @Override public String name() { return name; }
            @Override public String send(String to, String body) {
                box.add(new Sent("sms", to, name, body, Instant.now()));
                return "fake_sms_" + UUID.randomUUID();
            }
        };
    }

    @Bean SmsProvider fakeTwilio(FakeOutbox box) { return sms("twilio", box); }
    @Bean SmsProvider fakeTermii(FakeOutbox box) { return sms("termii", box); }

    @Bean
    EmailSender smtpEmail(JavaMailSender mail, FakeOutbox box, @Value("${plug.messaging.resend.from}") String from,
                          @Value("${plug.messaging.smtp-enabled:true}") boolean smtp) {
        return (to, subject, text, html) -> {
            box.add(new Sent("email", to, subject, text, Instant.now()));
            if (smtp) {
                try {
                    var msg = mail.createMimeMessage();
                    var h = new MimeMessageHelper(msg, true, "UTF-8");
                    h.setFrom(from);
                    h.setTo(to);
                    h.setSubject(subject);
                    h.setText(text, html);
                    mail.send(msg);
                } catch (Exception e) {
                    log.warn("Mailpit not reachable ({}); email kept in the fake outbox only", e.getClass().getSimpleName());
                }
            }
            return "fake_email_" + UUID.randomUUID();
        };
    }

    @Bean
    PushSender fakePush(FakeOutbox box) {
        return (tokens, title, body, data, category) -> {
            tokens.forEach(t -> box.add(new Sent("push", t, title, body, Instant.now())));
            // Tokens containing "invalid" behave like uninstalled apps, so token clean-up can be tested.
            return new PushSender.Result("fake_push_" + UUID.randomUUID(), tokens.stream().filter(t -> t.contains("invalid")).toList());
        };
    }

    @Bean
    WhatsAppClient fakeWhatsApp(FakeOutbox box) {
        return new WhatsAppClient() {
            @Override public String sendText(String to, String body) {
                box.add(new Sent("whatsapp", to, "text", body, Instant.now()));
                return "wamid.fake_" + UUID.randomUUID();
            }

            @Override public String sendTemplate(String to, String template, String language, List<String> params) {
                box.add(new Sent("whatsapp", to, template, String.join(", ", params), Instant.now()));
                return "wamid.fake_" + UUID.randomUUID();
            }

            @Override public boolean verifySignature(String rawBody, String header) {
                return header != null && header.equals("sha256=" + RealChannels.hmac("fake-whatsapp-secret", rawBody));
            }
        };
    }

    static Map<String, Object> view(Sent s) {
        return Map.of("channel", s.channel(), "to", s.to(), "title", s.title(), "body", s.body(), "at", s.at().toString());
    }
}
