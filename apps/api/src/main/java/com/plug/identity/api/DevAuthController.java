package com.plug.identity.api;

import com.plug.shared.error.ApiException;
import com.plug.shared.security.DevAuth;
import io.swagger.v3.oas.annotations.Hidden;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Local stand-in for Supabase phone OTP. The code is always 000000. Not present in staging or production. */
@RestController
@Profile("dev-auth")
@Hidden
class DevAuthController {
    private final DevAuth devAuth;

    DevAuthController(DevAuth devAuth) { this.devAuth = devAuth; }

    record OtpRequest(@Pattern(regexp = "\\+[1-9][0-9]{7,14}") String phone, String email) {}
    record VerifyRequest(@Pattern(regexp = "\\+[1-9][0-9]{7,14}") String phone, String email, String code) {}

    @PostMapping("/v1/dev/auth/otp")
    Map<String, Object> otp(@Valid @RequestBody OtpRequest r) { return Map.of("sent", true, "devCode", DevAuth.DEV_OTP); }

    @PostMapping("/v1/dev/auth/verify")
    Map<String, Object> verify(@Valid @RequestBody VerifyRequest r) {
        if (!DevAuth.DEV_OTP.equals(r.code())) throw ApiException.badRequest("bad-code", "That code is not right");
        var id = r.phone() != null ? DevAuth.userIdForPhone(r.phone()) : DevAuth.userIdForEmail(r.email());
        return Map.of("access_token", devAuth.issue(id, r.phone(), r.email()), "token_type", "bearer", "user_id", id);
    }

    @GetMapping("/.well-known/jwks.json")
    Map<String, Object> jwks() { return devAuth.jwks(); }
}
