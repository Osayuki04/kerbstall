package com.plug.messaging.app;

import com.plug.messaging.domain.Automation;
import com.plug.messaging.domain.AutomationRepository;
import com.plug.shared.error.ApiException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** B36: the six automatic messages, each on by default, with the channels a business picks. */
@Service
public class AutomationService {
    public record Kind(String kind, String title, String description, List<String> defaultChannels, List<String> allowedChannels) {}

    public static final List<Kind> KINDS = List.of(
        new Kind("appointment_reminder_24h", "Appointment reminder", "A text the day before, and a push two hours before.",
            List.of("sms", "push"), List.of("sms", "push", "email")),
        new Kind("order_ready", "Order ready", "Tell customers the moment you mark an order ready.",
            List.of("sms", "push"), List.of("sms", "push")),
        new Kind("abandoned_booking_1h", "Unfinished booking", "If someone doesn't finish paying, remind them an hour later.",
            List.of("sms", "push"), List.of("sms", "push", "email")),
        new Kind("receipt_sms_email", "Receipts", "Send a confirmation and receipt after every booking and order.",
            List.of("email", "sms", "push"), List.of("email", "sms", "push")),
        new Kind("review_request_3h", "Review request", "Ask for a review three hours after a visit or collection.",
            List.of("push", "sms"), List.of("push", "sms", "email")),
        new Kind("rebook_reminder_6w", "Rebook reminder", "Nudge clients who haven't booked again after six weeks.",
            List.of("sms", "push"), List.of("sms", "push", "email")));

    public record AutomationView(String kind, String title, String description, boolean enabled, List<String> channels,
                                 List<String> allowedChannels, Map<String, Object> settings, int sentLast30Days) {}

    public record AutomationUpdate(Boolean enabled, List<String> channels, Map<String, Object> settings) {}

    private final AutomationRepository automations;
    private final JdbcClient jdbc;

    public AutomationService(AutomationRepository automations, JdbcClient jdbc) {
        this.automations = automations;
        this.jdbc = jdbc;
    }

    static Kind kind(String k) {
        return KINDS.stream().filter(x -> x.kind().equals(k)).findFirst().orElseThrow(() -> ApiException.notFound("Automation"));
    }

    public boolean enabled(UUID businessId, String kind) {
        return automations.findByBusinessIdAndKind(businessId, kind).map(a -> a.enabled).orElse(true);
    }

    @SuppressWarnings("unchecked")
    public Set<String> channels(UUID businessId, String kind) {
        Kind k = kind(kind);
        return automations.findByBusinessIdAndKind(businessId, kind)
            .map(a -> a.settings.get("channels") instanceof List<?> l && !l.isEmpty() ? new LinkedHashSet<>((List<String>) l) : null)
            .orElseGet(() -> new LinkedHashSet<>(k.defaultChannels()));
    }

    /** Extra settings, e.g. {@code weeks} for the rebook reminder. */
    public Map<String, Object> settings(UUID businessId, String kind) {
        return automations.findByBusinessIdAndKind(businessId, kind).map(a -> a.settings).orElse(Map.of());
    }

    @Transactional(readOnly = true)
    public List<AutomationView> list(UUID businessId) {
        Map<String, Automation> rows = new HashMap<>();
        automations.findByBusinessId(businessId).forEach(a -> rows.put(a.kind, a));
        Map<String, Integer> sent = new HashMap<>();
        jdbc.sql("""
            SELECT payload->>'automation' AS kind, count(DISTINCT COALESCE(ref_id::text, id::text)) AS n FROM notification_log
            WHERE business_id = :b AND status = 'sent' AND payload ? 'automation' AND created_at > now() - interval '30 days'
            GROUP BY 1""").param("b", businessId)
            .query((rs, i) -> sent.put(rs.getString("kind"), rs.getInt("n"))).list();
        List<AutomationView> out = new ArrayList<>();
        for (Kind k : KINDS) {
            Automation a = rows.get(k.kind());
            out.add(new AutomationView(k.kind(), k.title(), k.description(), a == null || a.enabled,
                new ArrayList<>(channels(businessId, k.kind())), k.allowedChannels(), a == null ? Map.of() : a.settings,
                sent.getOrDefault(k.kind(), 0)));
        }
        return out;
    }

    @Transactional
    public AutomationView update(UUID businessId, String kind, AutomationUpdate in) {
        Kind k = kind(kind);
        Automation a = automations.findByBusinessIdAndKind(businessId, kind).orElseGet(() -> {
            Automation n = new Automation();
            n.businessId = businessId;
            n.kind = kind;
            return n;
        });
        if (in.enabled() != null) a.enabled = in.enabled();
        Map<String, Object> settings = new HashMap<>(a.settings);
        if (in.settings() != null) {
            if ("rebook_reminder_6w".equals(kind) && in.settings().get("weeks") instanceof Number w && (w.intValue() < 2 || w.intValue() > 26)) {
                throw ApiException.badRequest("bad-weeks", "Choose between 2 and 26 weeks");
            }
            settings.putAll(in.settings());
        }
        if (in.channels() != null) {
            if (in.channels().isEmpty()) throw ApiException.badRequest("no-channels", "Pick at least one way to send it");
            for (String c : in.channels()) {
                if (!k.allowedChannels().contains(c)) throw ApiException.badRequest("bad-channel", c + " is not available for this message");
            }
            settings.put("channels", in.channels());
        }
        a.settings = settings;
        a.updatedAt = java.time.Instant.now();
        automations.save(a);
        return list(businessId).stream().filter(v -> v.kind().equals(kind)).findFirst().orElseThrow();
    }
}
