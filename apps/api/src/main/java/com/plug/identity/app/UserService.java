package com.plug.identity.app;

import com.plug.identity.domain.User;
import com.plug.identity.domain.UserRepository;
import com.plug.shared.error.ApiException;
import com.plug.shared.gdpr.PersonalDataContributor;
import com.plug.shared.money.Country;
import com.plug.shared.security.CurrentUser;
import com.plug.shared.security.RoleLookup;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService implements RoleLookup {

    public record UserContact(UUID id, String name, String firstName, String phone, String email, String country,
                              String avatarUrl) {}

    public record MeView(UUID id, String username, String name, String phone, String email, String avatarUrl, String country,
                         String defaultMode, List<String> interests, Double homeLat, Double homeLng,
                         boolean marketingOptIn, Set<String> roles) {}

    public record ProfileUpdate(String name, String email, String phone, String avatarUrl, String country, List<String> interests,
                                Double homeLat, Double homeLng, Boolean marketingOptIn, String defaultMode) {}

    private final UserRepository users;
    private final JdbcClient jdbc;
    private final Cache<UUID, Set<String>> roleCache = Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(30)).maximumSize(50_000).build();

    public UserService(UserRepository users, JdbcClient jdbc) {
        this.users = users;
        this.jdbc = jdbc;
    }

    /** Creates the app_user row for a Supabase user on first contact. */
    @Transactional
    public UserContact ensureCurrent() {
        return toContact(ensureCurrentUser());
    }

    private User ensureCurrentUser() {
        UUID id = CurrentUser.id();
        return users.findById(id).orElseGet(() -> {
            User u = new User();
            u.id = id;
            u.phone = CurrentUser.phone().map(p -> p.startsWith("+") ? p : "+" + p).orElse(null);
            u.email = CurrentUser.email().orElse(null);
            u.country = Country.fromPhone(u.phone).name();
            users.saveAndFlush(u);
            addRole(id, "customer");
            return u;
        });
    }

    @Transactional
    public MeView me() {
        User u = ensureCurrentUser();
        if (u.deletedAt != null) throw ApiException.forbidden("This account was deleted");
        return view(u);
    }

    @Transactional
    public MeView update(ProfileUpdate p) {
        User u = ensureCurrentUser();
        if (p.name() != null) u.name = p.name().trim();
        if (p.email() != null) {
            String email = p.email().isBlank() ? null : p.email().trim().toLowerCase();
            if (email == null && u.passwordHash != null) throw ApiException.badRequest("email-required", "Your account needs an email for password resets");
            if (email != null && users.findByEmailIgnoreCase(email).filter(o -> !o.id.equals(u.id)).isPresent()) {
                throw ApiException.conflict("email-taken", "Another account uses that email");
            }
            if (email != null && !email.equals(u.email)) u.emailVerifiedAt = null;
            u.email = email;
        }
        if (p.phone() != null) {
            String phone = p.phone().isBlank() ? null : p.phone().replaceAll("[\\s-]", "");
            if (phone != null && users.findByPhone(phone).filter(o -> !o.id.equals(u.id)).isPresent()) {
                throw ApiException.conflict("phone-taken", "Another account uses that number");
            }
            u.phone = phone;
            if (phone != null && p.country() == null) u.country = Country.fromPhone(phone).name();
        }
        if (p.avatarUrl() != null) u.avatarUrl = p.avatarUrl();
        if (p.country() != null) u.country = Country.of(p.country()).name();
        if (p.interests() != null) u.interests = List.copyOf(p.interests());
        if (p.homeLat() != null && p.homeLng() != null) {
            u.homeLat = p.homeLat();
            u.homeLng = p.homeLng();
        }
        if (p.marketingOptIn() != null) u.marketingOptIn = p.marketingOptIn();
        if (p.defaultMode() != null) u.defaultMode = User.Mode.valueOf(p.defaultMode());
        return view(users.save(u));
    }

    public Optional<UserContact> contact(UUID id) {
        return users.findById(id).filter(u -> u.deletedAt == null)
            .map(UserService::toContact);
    }

    public Map<UUID, UserContact> contacts(java.util.Collection<UUID> ids) {
        Map<UUID, UserContact> out = new LinkedHashMap<>();
        users.findAllById(ids).forEach(u -> out.put(u.id, toContact(u)));
        return out;
    }

    public Optional<UUID> findByPhone(String phone) { return users.findByPhone(phone).map(u -> u.id); }

    public Optional<String> stripeCustomerId(UUID userId) { return users.findById(userId).map(u -> u.stripeCustomerId); }

    @Transactional
    public void setStripeCustomerId(UUID userId, String customerId) {
        users.findById(userId).ifPresent(u -> u.stripeCustomerId = customerId);
    }

    @Transactional
    public void addRole(UUID userId, String role) {
        jdbc.sql("INSERT INTO user_role (user_id, role) VALUES (:u, :r) ON CONFLICT DO NOTHING")
            .param("u", userId).param("r", role).update();
        roleCache.invalidate(userId);
    }

    @Override
    public Set<String> rolesFor(UUID userId) {
        return roleCache.get(userId, id -> new TreeSet<>(jdbc.sql("SELECT role FROM user_role WHERE user_id = :u")
            .param("u", id).query(String.class).list()));
    }

    @Transactional
    public void registerDevice(String token, String platform) {
        UUID id = ensureCurrent().id;
        jdbc.sql("""
            INSERT INTO device_token (user_id, token, platform) VALUES (:u, :t, :p)
            ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform""")
            .param("u", id).param("t", token).param("p", platform).update();
    }

    @Transactional
    public void removeDevice(String token) {
        jdbc.sql("DELETE FROM device_token WHERE token = :t AND user_id = :u").param("t", token).param("u", CurrentUser.id()).update();
    }

    public List<String> pushTokens(UUID userId) {
        return jdbc.sql("SELECT token FROM device_token WHERE user_id = :u").param("u", userId).query(String.class).list();
    }

    public void removeInvalidPushToken(String token) {
        jdbc.sql("DELETE FROM device_token WHERE token = :t").param("t", token).update();
    }

    public boolean notificationEnabled(UUID userId, String channel, String topic) {
        return jdbc.sql("SELECT enabled FROM notification_pref WHERE user_id = :u AND channel = :c AND topic = :t")
            .param("u", userId).param("c", channel).param("t", topic).query(Boolean.class).optional().orElse(true);
    }

    public Map<String, Boolean> notificationPrefs(UUID userId) {
        Map<String, Boolean> out = new LinkedHashMap<>();
        for (String topic : List.of("reminders", "orders", "messages", "offers", "bookings", "summary")) {
            for (String channel : List.of("push", "sms", "email")) out.put(topic + "." + channel, true);
        }
        jdbc.sql("SELECT topic, channel, enabled FROM notification_pref WHERE user_id = :u").param("u", userId)
            .query((rs, i) -> Map.entry(rs.getString(1) + "." + rs.getString(2), rs.getBoolean(3)))
            .list().forEach(e -> out.put(e.getKey(), e.getValue()));
        return out;
    }

    @Transactional
    public void setNotificationPref(String topic, String channel, boolean enabled) {
        jdbc.sql("""
            INSERT INTO notification_pref (user_id, channel, topic, enabled) VALUES (:u, :c, :t, :e)
            ON CONFLICT (user_id, channel, topic) DO UPDATE SET enabled = EXCLUDED.enabled""")
            .param("u", ensureCurrent().id).param("c", channel).param("t", topic).param("e", enabled).update();
    }

    MeView view(User u) {
        return new MeView(u.id, u.username, u.name, u.phone, u.email, u.avatarUrl, u.country, u.defaultMode.name(), u.interests,
            u.homeLat, u.homeLng, u.marketingOptIn, rolesFor(u.id));
    }

    /** Personal data in this module. */
    @org.springframework.stereotype.Component
    static class IdentityData implements PersonalDataContributor {
        private final UserRepository users;
        private final JdbcClient jdbc;

        IdentityData(UserRepository users, JdbcClient jdbc) {
            this.users = users;
            this.jdbc = jdbc;
        }

        @Override public String section() { return "profile"; }

        @Override
        public Object export(UUID userId) {
            return users.findById(userId).map(u -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", u.id);
                m.put("username", u.username);
                m.put("name", u.name);
                m.put("phone", u.phone);
                m.put("email", u.email);
                m.put("country", u.country);
                m.put("interests", u.interests);
                m.put("createdAt", u.createdAt);
                m.put("devices", jdbc.sql("SELECT platform, created_at FROM device_token WHERE user_id = :u").param("u", userId).query().listOfRows());
                return m;
            }).orElse(Map.of());
        }

        @Override
        @Transactional
        public void erase(UUID userId) {
            users.findById(userId).ifPresent(u -> {
                u.name = "Deleted user";
                u.username = null;
                u.passwordHash = null;
                u.phone = null;
                u.email = null;
                u.avatarUrl = null;
                u.homeLat = null;
                u.homeLng = null;
                u.interests = List.of();
                u.deletedAt = Instant.now();
            });
            jdbc.sql("DELETE FROM device_token WHERE user_id = :u").param("u", userId).update();
            jdbc.sql("DELETE FROM auth_refresh_token WHERE user_id = :u").param("u", userId).update();
            jdbc.sql("DELETE FROM password_reset WHERE user_id = :u").param("u", userId).update();
            jdbc.sql("DELETE FROM notification_pref WHERE user_id = :u").param("u", userId).update();
        }
    }

    private static UserContact toContact(User u) {
        return new UserContact(u.id, u.name, u.firstName(), u.phone, u.email, u.country, u.avatarUrl);
    }
}
