package com.plug.identity.app;

import com.nimbusds.jwt.JWTClaimsSet;
import com.plug.identity.domain.User;
import com.plug.identity.domain.UserRepository;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import com.plug.shared.money.Country;
import com.plug.shared.security.AuthProperties;
import com.plug.shared.security.TokenKeys;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Username and password sign-in, owned by the API.
 * <ul>
 *   <li>Passwords are hashed with bcrypt (cost 12).</li>
 *   <li>Access tokens are RS256 JWTs that live 15 minutes. Refresh tokens are random, stored only as a SHA-256 hash,
 *       and replaced on every use; presenting a replaced token revokes that whole sign-in.</li>
 *   <li>Password reset sends a single-use link by email; using it signs out every device.</li>
 * </ul>
 */
@Service
public class AuthService {
    public static final int MIN_PASSWORD = 8;
    /** bcrypt only reads the first 72 bytes. */
    public static final int MAX_PASSWORD_BYTES = 72;
    static final Pattern USERNAME = Pattern.compile("^[a-z0-9][a-z0-9_.]{2,29}$");
    private static final List<String> RESERVED = List.of("admin", "plug", "support", "help", "root", "api", "www", "staff",
        "system", "account", "settings", "dashboard", "marketplace", "sign-in", "signin", "signup");

    public record Tokens(String accessToken, String tokenType, long expiresIn, String refreshToken, long refreshExpiresIn,
                         UUID userId) {}

    public record SignUp(String username, String email, String password, String name, String country, String defaultMode) {}

    private final UserRepository users;
    private final UserService userService;
    private final JdbcClient jdbc;
    private final TokenKeys keys;
    private final AuthProperties props;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final String webUrl;
    private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder(12);
    private final SecureRandom random = new SecureRandom();
    /** Compared against when no account matches, so a wrong username takes as long as a wrong password. */
    private final String dummyHash = bcrypt.encode("not-a-real-password-" + UUID.randomUUID());

    private final SupabaseTokenVerifier supabase;

    public AuthService(UserRepository users, UserService userService, JdbcClient jdbc, TokenKeys keys, AuthProperties props,
                       ApplicationEventPublisher events, Clock clock, @Value("${plug.public-web-url}") String webUrl,
                       SupabaseTokenVerifier supabase) {
        this.supabase = supabase;
        this.users = users;
        this.userService = userService;
        this.jdbc = jdbc;
        this.keys = keys;
        this.props = props;
        this.events = events;
        this.clock = clock;
        this.webUrl = webUrl;
    }

    // ---- sign up and sign in ----

    @Transactional
    public Tokens signUp(SignUp s, String userAgent) {
        String username = normaliseUsername(s.username());
        String email = normaliseEmail(s.email());
        checkUsername(username);
        checkPassword(s.password(), username, email);
        if (users.findByUsername(username).isPresent()) throw ApiException.conflict("username-taken", "That username is taken");
        if (users.findByEmailIgnoreCase(email).isPresent()) {
            throw ApiException.conflict("email-taken", "There is already an account with that email. Sign in or reset your password.");
        }
        User u = new User();
        u.id = UUID.randomUUID();
        u.username = username;
        u.email = email;
        u.passwordHash = bcrypt.encode(s.password());
        u.passwordChangedAt = clock.instant();
        u.name = s.name() == null || s.name().isBlank() ? null : s.name().trim();
        if (s.country() != null) u.country = Country.of(s.country()).name();
        if (s.defaultMode() != null) u.defaultMode = User.Mode.valueOf(s.defaultMode());
        users.saveAndFlush(u);
        userService.addRole(u.id, "customer");
        return issue(u.id, UUID.randomUUID(), userAgent);
    }

    /** {@code login} is a username or an email address. */
    @Transactional(noRollbackFor = ApiException.class)
    public Tokens signIn(String login, String password, String userAgent) {
        Optional<User> found = findByLogin(login).filter(u -> u.deletedAt == null && u.passwordHash != null);
        boolean ok = bcrypt.matches(password == null ? "" : password, found.map(u -> u.passwordHash).orElse(dummyHash));
        if (found.isEmpty() || !ok) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "bad-credentials", "That username or password is not right");
        }
        User u = found.get();
        if (bcrypt.upgradeEncoding(u.passwordHash)) u.passwordHash = bcrypt.encode(password);
        return issue(u.id, UUID.randomUUID(), userAgent);
    }

    // ---- Google and Microsoft, through Supabase Auth ----

    public record OAuthResult(Tokens tokens, boolean created) {}

    /**
     * Swaps a Supabase access token (after Google or Microsoft sign-in) for a Kerbstall session. The first time, the identity
     * is linked to the account with the same verified email, or a new account is made with a username from the email.
     */
    @Transactional
    public OAuthResult oauth(String supabaseToken, String userAgent) {
        SupabaseTokenVerifier.Identity id = supabase.verify(supabaseToken);
        Optional<UUID> linked = jdbc.sql("SELECT user_id FROM auth_identity WHERE provider = 'supabase' AND subject = ?")
            .param(id.subject()).query(UUID.class).optional();
        boolean created = false;
        UUID userId;
        if (linked.isPresent()) {
            userId = linked.get();
        } else {
            String email = id.email() == null ? null : normaliseEmail(id.email());
            Optional<User> byEmail = email != null && id.emailVerified() ? users.findByEmailIgnoreCase(email) : Optional.empty();
            if (byEmail.isPresent()) {
                userId = byEmail.get().id;
            } else {
                if (email != null && users.findByEmailIgnoreCase(email).isPresent()) {
                    throw ApiException.conflict("email-taken", "There is already an account with that email. Sign in with your password first.");
                }
                User u = new User();
                u.id = UUID.randomUUID();
                u.username = freeUsername(email == null ? id.name() : email.substring(0, email.indexOf('@')));
                u.email = email;
                u.name = id.name();
                u.avatarUrl = id.avatarUrl();
                users.saveAndFlush(u);
                userService.addRole(u.id, "customer");
                userId = u.id;
                created = true;
            }
            jdbc.sql("INSERT INTO auth_identity (provider, subject, user_id, via, email) VALUES ('supabase', ?, ?, ?, ?)")
                .params(id.subject(), userId, id.provider(), email).update();
        }
        User u = users.findById(userId).orElseThrow(AuthService::signedOut);
        if (u.deletedAt != null) throw ApiException.forbidden("This account was deleted");
        jdbc.sql("UPDATE auth_identity SET last_used_at = now() WHERE provider = 'supabase' AND subject = ?").param(id.subject()).update();
        return new OAuthResult(issue(userId, UUID.randomUUID(), userAgent), created);
    }

    /** A username from an email or name: lower case, allowed characters only, a number added until it is free. */
    String freeUsername(String seed) {
        String base = seed == null ? "" : seed.toLowerCase(java.util.Locale.ROOT).replaceAll("[^a-z0-9_.]", "").replaceAll("^[^a-z0-9]+", "");
        if (base.length() > 24) base = base.substring(0, 24);
        if (base.length() < 3) base = (base + "plug").substring(0, Math.max(3, base.length() + 4));
        String candidate = base;
        while (RESERVED.contains(candidate) || !USERNAME.matcher(candidate).matches() || users.findByUsername(candidate).isPresent()) {
            candidate = base + (1000 + random.nextInt(9000));
        }
        return candidate;
    }

    // ---- refresh tokens ----

    private record Stored(UUID id, UUID userId, UUID familyId, Instant expiresAt, Instant revokedAt) {}

    /** Swaps a refresh token for a new pair. A token that was already swapped revokes its family. */
    @Transactional(noRollbackFor = ApiException.class)
    public Tokens refresh(String refreshToken, String userAgent) {
        Stored t = findRefresh(refreshToken).orElseThrow(AuthService::signedOut);
        Instant now = clock.instant();
        if (t.revokedAt() != null) {
            revokeFamily(t.familyId());
            throw signedOut();
        }
        if (!t.expiresAt().isAfter(now)) throw signedOut();
        boolean active = users.findById(t.userId()).map(u -> u.deletedAt == null).orElse(false);
        if (!active) {
            revokeFamily(t.familyId());
            throw signedOut();
        }
        Tokens next = issue(t.userId(), t.familyId(), userAgent);
        UUID nextId = jdbc.sql("SELECT id FROM auth_refresh_token WHERE token_hash = ?").param(sha256(next.refreshToken()))
            .query(UUID.class).single();
        int swapped = jdbc.sql("UPDATE auth_refresh_token SET revoked_at = ?, replaced_by = ? WHERE id = ? AND revoked_at IS NULL")
            .params(java.sql.Timestamp.from(now), nextId, t.id()).update();
        if (swapped == 0) {
            // Two refreshes raced with the same token: treat as reuse.
            revokeFamily(t.familyId());
            throw signedOut();
        }
        return next;
    }

    @Transactional
    public void signOut(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) return;
        findRefresh(refreshToken).ifPresent(t -> revokeFamily(t.familyId()));
    }

    @Transactional
    public void signOutEverywhere(UUID userId) {
        jdbc.sql("UPDATE auth_refresh_token SET revoked_at = now() WHERE user_id = ? AND revoked_at IS NULL").param(userId).update();
    }

    // ---- passwords ----

    /** Always looks the same to the caller, whether or not the email has an account. */
    @Transactional
    public void forgotPassword(String email) {
        if (email == null || email.isBlank()) return;
        users.findByEmailIgnoreCase(email.trim()).filter(u -> u.deletedAt == null).ifPresent(u -> {
            jdbc.sql("UPDATE password_reset SET used_at = now() WHERE user_id = ? AND used_at IS NULL").param(u.id).update();
            String token = randomToken();
            jdbc.sql("INSERT INTO password_reset (user_id, token_hash, expires_at) VALUES (?, ?, ?)")
                .params(u.id, sha256(token), java.sql.Timestamp.from(clock.instant().plus(props.resetTtl()))).update();
            String link = webUrl + "/reset-password?token=" + token;
            events.publishEvent(new Events.PasswordResetRequested(u.id, u.email, u.firstName(), u.username, link,
                (int) props.resetTtl().toMinutes()));
        });
    }

    @Transactional
    public void resetPassword(String token, String newPassword) {
        if (token == null || token.isBlank()) throw badResetLink();
        var row = jdbc.sql("SELECT id, user_id, expires_at, used_at FROM password_reset WHERE token_hash = ? FOR UPDATE")
            .param(sha256(token))
            .query((rs, i) -> new Object[] {rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                rs.getTimestamp(3).toInstant(), rs.getTimestamp(4)})
            .optional().orElseThrow(AuthService::badResetLink);
        if (row[3] != null || !((Instant) row[2]).isAfter(clock.instant())) throw badResetLink();
        User u = users.findById((UUID) row[1]).filter(x -> x.deletedAt == null).orElseThrow(AuthService::badResetLink);
        checkPassword(newPassword, u.username, u.email);
        u.passwordHash = bcrypt.encode(newPassword);
        u.passwordChangedAt = clock.instant();
        // The link reached their inbox, so the address works.
        if (u.emailVerifiedAt == null) u.emailVerifiedAt = clock.instant();
        jdbc.sql("UPDATE password_reset SET used_at = now() WHERE id = ?").param(row[0]).update();
        signOutEverywhere(u.id);
    }

    @Transactional
    public Tokens changePassword(UUID userId, String current, String next, String userAgent) {
        User u = users.findById(userId).orElseThrow(AuthService::signedOut);
        if (u.passwordHash == null || !bcrypt.matches(current == null ? "" : current, u.passwordHash)) {
            throw ApiException.badRequest("bad-password", "Your current password is not right");
        }
        checkPassword(next, u.username, u.email);
        u.passwordHash = bcrypt.encode(next);
        u.passwordChangedAt = clock.instant();
        signOutEverywhere(u.id);
        return issue(u.id, UUID.randomUUID(), userAgent);
    }

    /** For people who signed up with a phone code and have no username yet, or who want a new one. */
    @Transactional
    public void setUsername(UUID userId, String username) {
        String name = normaliseUsername(username);
        checkUsername(name);
        users.findByUsername(name).filter(u -> !u.id.equals(userId)).ifPresent(u -> {
            throw ApiException.conflict("username-taken", "That username is taken");
        });
        users.findById(userId).orElseThrow(AuthService::signedOut).username = name;
    }

    public boolean usernameAvailable(String username) {
        String name = normaliseUsername(username);
        return USERNAME.matcher(name).matches() && !RESERVED.contains(name) && users.findByUsername(name).isEmpty();
    }

    /** A bcrypt hash, for seed data. */
    public String hashPassword(String password) { return bcrypt.encode(password); }

    // ---- rules ----

    static String normaliseUsername(String s) {
        if (s == null) return "";
        String t = s.trim();
        if (t.startsWith("@")) t = t.substring(1);
        return t.toLowerCase(Locale.ROOT);
    }

    private static String normaliseEmail(String s) {
        String e = s == null ? "" : s.trim().toLowerCase(Locale.ROOT);
        if (!e.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") || e.length() > 254) {
            throw ApiException.badRequest("bad-email", "That email does not look right");
        }
        return e;
    }

    static void checkUsername(String username) {
        if (!USERNAME.matcher(username).matches()) {
            throw ApiException.badRequest("bad-username",
                "Usernames are 3 to 30 letters, numbers, dots or underscores, and start with a letter or number");
        }
        if (RESERVED.contains(username)) throw ApiException.conflict("username-taken", "That username is taken");
    }

    static void checkPassword(String password, String username, String email) {
        if (password == null || password.length() < MIN_PASSWORD) {
            throw ApiException.badRequest("weak-password", "Use at least " + MIN_PASSWORD + " characters");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw ApiException.badRequest("weak-password", "Use at most " + MAX_PASSWORD_BYTES + " characters");
        }
        String lower = password.toLowerCase(Locale.ROOT);
        if ((username != null && !username.isBlank() && lower.contains(username))
                || (email != null && lower.equals(email.toLowerCase(Locale.ROOT)))) {
            throw ApiException.badRequest("weak-password", "Your password can't contain your username or email");
        }
        if (password.chars().distinct().count() < 4 || COMMON.contains(lower)) {
            throw ApiException.badRequest("weak-password", "That password is too easy to guess");
        }
    }

    private static final List<String> COMMON = List.of("password", "password1", "password123", "12345678", "123456789",
        "1234567890", "qwerty123", "qwertyuiop", "iloveyou", "11111111", "abc12345", "letmein1", "welcome1", "football",
        "baseball", "sunshine", "princess", "passw0rd", "trustno1", "00000000");

    // ---- tokens ----

    private Optional<User> findByLogin(String login) {
        if (login == null || login.isBlank()) return Optional.empty();
        String t = login.trim();
        return t.contains("@") && !t.startsWith("@") ? users.findByEmailIgnoreCase(t) : users.findByUsername(normaliseUsername(t));
    }

    private Tokens issue(UUID userId, UUID familyId, String userAgent) {
        Instant now = clock.instant();
        Instant exp = now.plus(props.accessTtl());
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
            .issuer(props.issuer())
            .audience(AuthProperties.AUDIENCE)
            .subject(userId.toString())
            .issueTime(Date.from(now))
            .notBeforeTime(Date.from(now))
            .expirationTime(Date.from(exp))
            .jwtID(UUID.randomUUID().toString())
            .claim("typ", "access")
            .build();
        String refresh = randomToken();
        jdbc.sql("INSERT INTO auth_refresh_token (user_id, family_id, token_hash, expires_at, user_agent) VALUES (?, ?, ?, ?, ?)")
            .params(userId, familyId, sha256(refresh), java.sql.Timestamp.from(now.plus(props.refreshTtl())),
                userAgent == null ? null : userAgent.substring(0, Math.min(200, userAgent.length())))
            .update();
        return new Tokens(keys.sign(claims), "bearer", props.accessTtl().toSeconds(), refresh, props.refreshTtl().toSeconds(), userId);
    }

    private Optional<Stored> findRefresh(String token) {
        if (token == null || token.isBlank() || token.length() > 200) return Optional.empty();
        return jdbc.sql("SELECT id, user_id, family_id, expires_at, revoked_at FROM auth_refresh_token WHERE token_hash = ? FOR UPDATE")
            .param(sha256(token))
            .query((rs, i) -> new Stored(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                rs.getTimestamp(4).toInstant(), rs.getTimestamp(5) == null ? null : rs.getTimestamp(5).toInstant()))
            .optional();
    }

    private void revokeFamily(UUID familyId) {
        jdbc.sql("UPDATE auth_refresh_token SET revoked_at = now() WHERE family_id = ? AND revoked_at IS NULL").param(familyId).update();
    }

    private String randomToken() {
        byte[] b = new byte[32];
        random.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    static String sha256(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static ApiException signedOut() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "signed-out", "Your session has ended. Sign in again.");
    }

    private static ApiException badResetLink() {
        return ApiException.badRequest("bad-reset-link", "That reset link has expired or was already used. Ask for a new one.");
    }
}
