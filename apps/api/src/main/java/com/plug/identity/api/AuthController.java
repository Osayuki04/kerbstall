package com.plug.identity.api;

import com.plug.identity.app.AuthService;
import com.plug.shared.security.CurrentUser;
import com.plug.shared.security.TokenKeys;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Auth", description = "Username and password sign-in, refresh tokens and password reset")
public class AuthController {
    private final AuthService auth;
    private final TokenKeys keys;

    public AuthController(AuthService auth, TokenKeys keys) {
        this.auth = auth;
        this.keys = keys;
    }

    public record SignUpRequest(@NotBlank @Size(max = 31) String username,
                                @NotBlank @Size(max = 254) String email,
                                @NotBlank @Size(max = 200) String password,
                                @Size(max = 80) String name,
                                @Pattern(regexp = "GB|NG|GH") String country,
                                @Pattern(regexp = "customer|business") String defaultMode) {}

    public record SignInRequest(@NotBlank @Size(max = 254) String login, @NotBlank @Size(max = 200) String password) {}

    public record RefreshRequest(@NotBlank @Size(max = 200) String refreshToken) {}

    public record SignOutRequest(@Size(max = 200) String refreshToken) {}

    public record ForgotRequest(@NotBlank @Size(max = 254) String email) {}

    public record ResetRequest(@NotBlank @Size(max = 200) String token, @NotBlank @Size(max = 200) String password) {}

    public record ChangePasswordRequest(@NotBlank @Size(max = 200) String currentPassword,
                                        @NotBlank @Size(max = 200) String newPassword) {}

    public record UsernameRequest(@NotBlank @Size(max = 31) String username) {}

    public record Availability(boolean available) {}

    private static <T> ResponseEntity<T> noStore(HttpStatus status, T body) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(body);
    }

    @PostMapping("/v1/auth/sign-up")
    @Operation(summary = "Create an account and sign in")
    public ResponseEntity<AuthService.Tokens> signUp(@Valid @RequestBody SignUpRequest r,
                                                     @RequestHeader(value = HttpHeaders.USER_AGENT, required = false) String ua) {
        return noStore(HttpStatus.CREATED, auth.signUp(new AuthService.SignUp(r.username(), r.email(), r.password(), r.name(),
            r.country(), r.defaultMode()), ua));
    }

    @PostMapping("/v1/auth/sign-in")
    @Operation(summary = "Sign in with a username (or email) and password")
    public ResponseEntity<AuthService.Tokens> signIn(@Valid @RequestBody SignInRequest r,
                                                     @RequestHeader(value = HttpHeaders.USER_AGENT, required = false) String ua) {
        return noStore(HttpStatus.OK, auth.signIn(r.login(), r.password(), ua));
    }

    public record OAuthRequest(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max = 8192) String supabaseAccessToken) {}

    @PostMapping("/v1/auth/oauth")
    @Operation(summary = "Sign in with Google or Microsoft: swap the Supabase Auth access token for a Kerbstall session",
        description = "201 when this made a new account, 200 when it signed in to an existing one.")
    public ResponseEntity<AuthService.Tokens> oauth(@Valid @RequestBody OAuthRequest r,
                                                    @RequestHeader(value = HttpHeaders.USER_AGENT, required = false) String ua) {
        AuthService.OAuthResult res = auth.oauth(r.supabaseAccessToken(), ua);
        return noStore(res.created() ? HttpStatus.CREATED : HttpStatus.OK, res.tokens());
    }

    @PostMapping("/v1/auth/refresh")
    @Operation(summary = "Swap a refresh token for a new access and refresh token")
    public ResponseEntity<AuthService.Tokens> refresh(@Valid @RequestBody RefreshRequest r,
                                                      @RequestHeader(value = HttpHeaders.USER_AGENT, required = false) String ua) {
        return noStore(HttpStatus.OK, auth.refresh(r.refreshToken(), ua));
    }

    @PostMapping("/v1/auth/sign-out")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "End this sign-in: the refresh token stops working")
    public void signOut(@Valid @RequestBody SignOutRequest r) { auth.signOut(r.refreshToken()); }

    @PostMapping("/v1/auth/password/forgot")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Email a password reset link. Answers the same whether or not the email has an account.")
    public void forgot(@Valid @RequestBody ForgotRequest r) { auth.forgotPassword(r.email()); }

    @PostMapping("/v1/auth/password/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Set a new password with the token from the reset email. Signs out every device.")
    public void reset(@Valid @RequestBody ResetRequest r) { auth.resetPassword(r.token(), r.password()); }

    @GetMapping("/v1/auth/username-available")
    @Operation(summary = "Whether a username is free to take")
    public Availability usernameAvailable(@RequestParam @Size(max = 31) String username) {
        return new Availability(auth.usernameAvailable(username));
    }

    @PostMapping("/v1/me/password")
    @Operation(summary = "Change your password. Other devices are signed out; this one gets new tokens.")
    public ResponseEntity<AuthService.Tokens> changePassword(@Valid @RequestBody ChangePasswordRequest r,
                                                             @RequestHeader(value = HttpHeaders.USER_AGENT, required = false) String ua) {
        return noStore(HttpStatus.OK, auth.changePassword(CurrentUser.id(), r.currentPassword(), r.newPassword(), ua));
    }

    @PostMapping("/v1/me/username")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Change your username")
    public void setUsername(@Valid @RequestBody UsernameRequest r) { auth.setUsername(CurrentUser.id(), r.username()); }

    @PostMapping("/v1/me/sign-out-everywhere")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Sign out every device")
    public void signOutEverywhere() { auth.signOutEverywhere(CurrentUser.id()); }

    @GetMapping("/.well-known/jwks.json")
    @Operation(hidden = true)
    public Map<String, Object> jwks() { return keys.jwks(); }
}
