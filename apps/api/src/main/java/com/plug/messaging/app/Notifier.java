package com.plug.messaging.app;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.identity.app.UserService;
import com.plug.shared.security.Pii;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sends notifications through an outbox. {@link #enqueue} writes one {@code notification_log} row per channel,
 * deduplicated on {@code dedupe_key}, so the same reminder can never go twice even if a job runs again. Rows due now
 * are sent right after the surrounding transaction commits; later ones (and any retries) are sent by the dispatcher
 * job. At send time the row's guard and automation switch are checked again, so a reminder for a booking that was
 * cancelled in the meantime is skipped rather than sent.
 */
@Service
public class Notifier {
    private static final Logger log = LoggerFactory.getLogger(Notifier.class);
    public static final int MAX_ATTEMPTS = 5;

    /** What to send. Build with {@link #to(UUID)} or {@link #toContact(String, String)}. */
    public static final class Notice {
        String template;
        UUID businessId;
        UUID userId;
        String phone;
        String email;
        final Map<String, Object> params = new LinkedHashMap<>();
        final Set<String> channels = new LinkedHashSet<>();
        String topic;
        String dedupeKey;
        String refType;
        UUID refId;
        boolean feed;
        String guard;
        String automation;
        Instant sendAt;
        String category;

        public Notice template(String t) { this.template = t; return this; }
        public Notice business(UUID id) { this.businessId = id; return this; }
        public Notice param(String k, Object v) { if (v != null) params.put(k, v); return this; }
        public Notice params(Map<String, ?> p) { p.forEach(this::param); return this; }
        public Notice channels(String... c) { channels.addAll(List.of(c)); return this; }
        public Notice channels(Set<String> c) { channels.addAll(c); return this; }
        /** Preference topic (reminders, orders, offers, messages). Null for account messages people cannot turn off. */
        public Notice topic(String t) { this.topic = t; return this; }
        public Notice dedupe(String key) { this.dedupeKey = key; return this; }
        public Notice ref(String type, UUID id) { this.refType = type; this.refId = id; return this; }
        /** Also show it in the in-app notification feed (C19). */
        public Notice feed() { this.feed = true; return this; }
        /** Checked again at send time; see {@link NoticeGuards}. */
        public Notice guard(String g) { this.guard = g; return this; }
        /** The B36 automation this belongs to; skipped if the business has turned it off. */
        public Notice automation(String kind) { this.automation = kind; return this; }
        public Notice at(Instant when) { this.sendAt = when; return this; }
        /** Push category, for lock-screen actions (C31). */
        public Notice category(String c) { this.category = c; return this; }
    }

    public static Notice to(UUID userId) {
        Notice n = new Notice();
        n.userId = userId;
        return n;
    }

    /** For people without an account: a staff invitee, a walk-in client, a business email address. */
    public static Notice toContact(String phone, String email) {
        Notice n = new Notice();
        n.phone = phone;
        n.email = email;
        return n;
    }

    private final JdbcClient jdbc;
    private final UserService users;
    private final AutomationService automations;
    private final NoticeGuards guards;
    private final ChannelSender sender;
    private final ObjectMapper mapper;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final boolean async;

    public Notifier(JdbcClient jdbc, UserService users, AutomationService automations, NoticeGuards guards, ChannelSender sender,
                    ObjectMapper mapper, TransactionTemplate tx, Clock clock, @Value("${plug.messaging.async:true}") boolean async) {
        this.jdbc = jdbc;
        this.users = users;
        this.automations = automations;
        this.guards = guards;
        this.sender = sender;
        this.mapper = mapper;
        this.tx = tx;
        this.clock = clock;
        this.async = async;
    }

    /** Writes the outbox rows. Returns the ids written (empty when everything was a duplicate or turned off). */
    public List<UUID> enqueue(Notice n) {
        if (n.template == null || !Templates.exists(n.template)) throw new IllegalArgumentException("Unknown template " + n.template);
        if (n.automation != null && n.businessId != null && !automations.enabled(n.businessId, n.automation)) return List.of();
        Instant now = clock.instant();
        Instant sendAt = n.sendAt == null || n.sendAt.isBefore(now) ? now : n.sendAt;
        UserService.UserContact contact = n.userId == null ? null : users.contact(n.userId).orElse(null);
        if (n.userId != null && contact == null) return List.of();
        String phone = contact != null ? contact.phone() : n.phone;
        String email = contact != null ? contact.email() : n.email;

        List<UUID> ids = new ArrayList<>();
        boolean feedPlaced = false;
        for (String channel : n.channels) {
            if (n.userId != null && n.topic != null && !users.notificationEnabled(n.userId, channel, n.topic)) continue;
            String recipient = switch (channel) {
                case "sms", "whatsapp" -> phone == null ? null : Pii.maskPhone(phone);
                case "email" -> email == null ? null : Pii.maskEmail(email);
                case "push" -> n.userId == null ? null : "device";
                default -> throw new IllegalArgumentException("Unknown channel " + channel);
            };
            if (recipient == null) continue;
            Map<String, Object> payload = new HashMap<>();
            payload.put("params", n.params);
            if (n.userId == null) {
                if (n.phone != null) payload.put("phone", n.phone);
                if (n.email != null) payload.put("email", n.email);
            }
            if (n.guard != null) payload.put("guard", n.guard);
            if (n.automation != null) payload.put("automation", n.automation);
            if (n.category != null) payload.put("category", n.category);
            if (n.feed && !feedPlaced) payload.put("feed", true);
            UUID id = jdbc.sql("""
                INSERT INTO notification_log (user_id, business_id, recipient, channel, template, ref_type, ref_id, dedupe_key, status, send_at, payload)
                VALUES (:u, :b, :r, :c, :t, :rt, :ri, :d, 'queued', :at, CAST(:p AS jsonb))
                ON CONFLICT (dedupe_key) DO NOTHING RETURNING id""")
                .param("u", n.userId).param("b", n.businessId).param("r", recipient).param("c", channel).param("t", n.template)
                .param("rt", n.refType).param("ri", n.refId).param("d", n.dedupeKey == null ? null : n.dedupeKey + ":" + channel)
                .param("at", Timestamp.from(sendAt)).param("p", json(payload))
                .query(UUID.class).optional().orElse(null);
            if (id != null) {
                ids.add(id);
                if (n.feed) feedPlaced = true;
            }
        }
        // Nothing to send on any channel (preferences, no contact details) but it still belongs in the feed.
        if (n.feed && !feedPlaced && n.userId != null && !sendAt.isAfter(now) && !duplicate(n.dedupeKey)) {
            addToFeed(n.userId, n.template, n.params, n.refType, n.refId);
        }
        if (!ids.isEmpty() && !sendAt.isAfter(now)) afterCommit(ids);
        return ids;
    }

    private boolean duplicate(String dedupeKey) {
        if (dedupeKey == null) return false;
        return jdbc.sql("SELECT count(*) FROM notification_log WHERE dedupe_key LIKE :k").param("k", dedupeKey + ":%")
            .query(Integer.class).single() > 0;
    }

    private void afterCommit(List<UUID> ids) {
        Runnable send = () -> ids.forEach(this::dispatchOne);
        Runnable run = async ? () -> Thread.ofVirtual().name("notify").start(send) : send;
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { run.run(); }
            });
        } else {
            run.run();
        }
    }

    /** Job: everything due (delayed messages and retries). */
    public int dispatchDue() {
        List<UUID> due = jdbc.sql("SELECT id FROM notification_log WHERE status = 'queued' AND send_at <= now() ORDER BY send_at LIMIT 500")
            .query(UUID.class).list();
        int sent = 0;
        for (UUID id : due) if (dispatchOne(id)) sent++;
        return sent;
    }

    private record Row(UUID id, UUID userId, UUID businessId, String channel, String template, String refType, UUID refId,
                       Map<String, Object> payload, int attempts, Instant createdAt) {}

    /** Sends one row if it is still queued. Safe to call from several places: the row is locked and re-checked. */
    public boolean dispatchOne(UUID id) {
        try {
            Boolean ok = tx.execute(s -> {
                Row r = jdbc.sql("""
                    SELECT id, user_id, business_id, channel, template, ref_type, ref_id, payload, attempts, created_at
                    FROM notification_log WHERE id = :id AND status = 'queued' FOR UPDATE SKIP LOCKED""")
                    .param("id", id)
                    .query((rs, i) -> new Row(rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class),
                        rs.getObject("business_id", UUID.class), rs.getString("channel"), rs.getString("template"),
                        rs.getString("ref_type"), rs.getObject("ref_id", UUID.class), parse(rs.getString("payload")),
                        rs.getInt("attempts"), rs.getTimestamp("created_at").toInstant()))
                    .optional().orElse(null);
                if (r == null) return false;
                return send(r);
            });
            return Boolean.TRUE.equals(ok);
        } catch (RuntimeException e) {
            log.warn("Notification {} could not be processed: {}", id, e.getClass().getSimpleName());
            return false;
        }
    }

    @SuppressWarnings("unchecked")
    private boolean send(Row r) {
        String guard = (String) r.payload.get("guard");
        if (guard != null && !guards.passes(guard, r.businessId, r.userId, r.refType, r.refId, r.createdAt)) {
            mark(r.id, "skipped", null, "guard:" + guard);
            return false;
        }
        String automation = (String) r.payload.get("automation");
        if (automation != null && r.businessId != null && !automations.enabled(r.businessId, automation)) {
            mark(r.id, "skipped", null, "automation off");
            return false;
        }
        Map<String, Object> params = (Map<String, Object>) r.payload.getOrDefault("params", Map.of());
        String phone;
        String email;
        if (r.userId != null) {
            var c = users.contact(r.userId).orElse(null);
            if (c == null) {
                mark(r.id, "skipped", null, "user gone");
                return false;
            }
            phone = c.phone();
            email = c.email();
        } else {
            phone = (String) r.payload.get("phone");
            email = (String) r.payload.get("email");
        }
        Templates.Rendered text = Templates.render(r.template, params);
        try {
            String ref = switch (r.channel) {
                case "sms" -> phone == null ? null : sender.sms(phone, text.text());
                case "email" -> email == null ? null : sender.email(email, text);
                case "whatsapp" -> phone == null ? null : sender.whatsappTemplate(phone, r.template, params);
                case "push" -> {
                    List<String> tokens = users.pushTokens(r.userId);
                    if (tokens.isEmpty()) yield null;
                    Map<String, Object> data = new HashMap<>();
                    if (r.refType != null) data.put("type", r.refType);
                    if (r.refId != null) data.put("id", r.refId.toString());
                    var res = sender.push(tokens, text, data, (String) r.payload.get("category"));
                    res.invalidTokens().forEach(users::removeInvalidPushToken);
                    yield res.ticketId() == null ? "expo" : res.ticketId();
                }
                default -> null;
            };
            if (ref == null) {
                mark(r.id, "skipped", null, "no recipient");
                // No device or contact for this channel, but the notice is still valid: it belongs in the in-app feed.
                if (Boolean.TRUE.equals(r.payload.get("feed")) && r.userId != null) addToFeed(r.userId, r.template, params, r.refType, r.refId);
                return false;
            }
            mark(r.id, "sent", ref, null);
            if (Boolean.TRUE.equals(r.payload.get("feed")) && r.userId != null) addToFeed(r.userId, r.template, params, r.refType, r.refId);
            return true;
        } catch (RuntimeException e) {
            int attempts = r.attempts + 1;
            String error = e.getClass().getSimpleName() + ": " + scrub(e.getMessage());
            if (attempts >= MAX_ATTEMPTS) {
                mark(r.id, "failed", null, error);
            } else {
                jdbc.sql("UPDATE notification_log SET attempts = :a, error = :e, send_at = :at WHERE id = :id")
                    .param("a", attempts).param("e", error).param("at", Timestamp.from(clock.instant().plus(Duration.ofMinutes((long) attempts * attempts))))
                    .param("id", r.id).update();
            }
            log.warn("Notification {} via {} failed (attempt {}): {}", r.id, r.channel, attempts, e.getClass().getSimpleName());
            return false;
        }
    }

    private void mark(UUID id, String status, String providerRef, String error) {
        jdbc.sql("""
            UPDATE notification_log SET status = :s, provider_ref = :p, error = :e, attempts = attempts + 1,
                   sent_at = CASE WHEN :s = 'sent' THEN now() ELSE sent_at END
            WHERE id = :id""").param("s", status).param("p", providerRef).param("e", error).param("id", id).update();
    }

    private void addToFeed(UUID userId, String template, Map<String, ?> params, String refType, UUID refId) {
        Templates.Rendered t = Templates.render(template, params);
        Map<String, Object> data = new HashMap<>();
        if (refType != null) data.put("type", refType);
        if (refId != null) data.put("id", refId.toString());
        jdbc.sql("INSERT INTO notification (user_id, kind, title, body, data) VALUES (:u, :k, :t, :b, CAST(:d AS jsonb))")
            .param("u", userId).param("k", template).param("t", t.title()).param("b", t.text()).param("d", json(data)).update();
    }

    /** Provider errors can echo the number back; keep digits out of the log table. */
    static String scrub(String s) {
        if (s == null) return null;
        String out = s.replaceAll("\\+?\\d[\\d ]{6,}\\d", "[number]").replaceAll("[\\w.+-]+@[\\w-]+\\.[\\w.]+", "[email]");
        return out.length() > 300 ? out.substring(0, 300) : out;
    }

    private String json(Object o) {
        try {
            return mapper.writeValueAsString(o);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private Map<String, Object> parse(String s) {
        try {
            return mapper.readValue(s, new TypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
