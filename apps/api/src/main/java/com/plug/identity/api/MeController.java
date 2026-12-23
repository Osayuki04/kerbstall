package com.plug.identity.api;

import com.plug.identity.app.AccountService;
import com.plug.identity.app.UserService;
import com.plug.shared.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/me")
@Tag(name = "Me", description = "The signed-in user (C05, C06, C07, C20, C21, C24)")
public class MeController {
    private final UserService users;
    private final AccountService accounts;

    public MeController(UserService users, AccountService accounts) {
        this.users = users;
        this.accounts = accounts;
    }

    @GetMapping
    @Operation(summary = "The signed-in user")
    public UserService.MeView me() { return users.me(); }

    public record ProfilePatch(@Size(max = 80) String name,
                               @jakarta.validation.constraints.Email String email,
                               @Pattern(regexp = "^$|\\+[1-9][0-9]{7,14}", message = "Use the international format, like +447700900123") String phone,
                               String avatarUrl,
                               @Pattern(regexp = "GB|NG|GH") String country,
                               @Size(max = 12) List<@Size(max = 40) String> interests,
                               Double homeLat, Double homeLng, Boolean marketingOptIn,
                               @Pattern(regexp = "customer|business") String defaultMode) {}

    @PatchMapping
    @Operation(summary = "Update name, email, phone, avatar, location, interests or default mode")
    public UserService.MeView update(@Valid @RequestBody ProfilePatch p) {
        return users.update(new UserService.ProfileUpdate(p.name(), p.email(), p.phone(), p.avatarUrl(), p.country(), p.interests(),
            p.homeLat(), p.homeLng(), p.marketingOptIn(), p.defaultMode()));
    }

    public record Device(@NotBlank @Size(max = 200) String token, @Pattern(regexp = "ios|android|web") String platform) {}

    @PostMapping("/devices")
    @Operation(summary = "Register an Expo push token")
    public ResponseEntity<Void> registerDevice(@Valid @RequestBody Device d) {
        users.registerDevice(d.token(), d.platform());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/devices")
    public ResponseEntity<Void> removeDevice(@Valid @RequestBody Device d) {
        users.removeDevice(d.token());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/notification-preferences")
    public Map<String, Boolean> prefs() { return users.notificationPrefs(users.ensureCurrent().id()); }

    public record Pref(@Pattern(regexp = "reminders|orders|messages|offers|bookings|summary") String topic,
                       @Pattern(regexp = "push|sms|email|whatsapp") String channel, boolean enabled) {}

    @PutMapping("/notification-preferences")
    public Map<String, Boolean> setPref(@Valid @RequestBody Pref p) {
        users.setNotificationPref(p.topic(), p.channel(), p.enabled());
        return users.notificationPrefs(CurrentUser.id());
    }

    @GetMapping("/export")
    @Operation(summary = "GDPR export of everything Kerbstall holds about you")
    public ResponseEntity<Map<String, Object>> export() {
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=plug-data.json")
            .body(accounts.export(CurrentUser.id()));
    }

    @DeleteMapping
    @Operation(summary = "Delete your account (GDPR erasure)")
    public ResponseEntity<Void> delete() {
        accounts.delete(CurrentUser.id());
        return ResponseEntity.noContent().build();
    }
}
