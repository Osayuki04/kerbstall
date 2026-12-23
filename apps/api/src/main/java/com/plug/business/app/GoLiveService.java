package com.plug.business.app;

import com.plug.business.domain.Business;
import com.plug.business.domain.BusinessRepository;
import com.plug.business.domain.LocationRepository;
import com.plug.identity.app.VerificationService;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Decides when a business may go live (B05–B10). A business goes live only when every required check is approved.
 */
@Service
public class GoLiveService {
    /** Categories that need a council licence (UK special treatment licence and similar). */
    public static final Set<String> LICENSED_CATEGORIES = Set.of("massage", "tattoo", "piercing", "aesthetics");

    public record CheckStatus(String type, String status, boolean required) {}

    public record VerificationSummary(String businessStatus, List<CheckStatus> checks, List<String> missing, boolean canSubmit) {}

    private static final SecureRandom RANDOM = new SecureRandom();

    private final BusinessRepository businesses;
    private final LocationRepository locations;
    private final VerificationService verifications;
    private final ApplicationEventPublisher events;
    private final StringRedisTemplate redis;

    public GoLiveService(BusinessRepository businesses, LocationRepository locations, VerificationService verifications,
                         ApplicationEventPublisher events, StringRedisTemplate redis) {
        this.businesses = businesses;
        this.locations = locations;
        this.verifications = verifications;
        this.events = events;
        this.redis = redis;
    }

    public static Set<String> requiredChecks(Business b) {
        Set<String> req = new LinkedHashSet<>(List.of("phone", "email", "id_document", "selfie", "address", "bank"));
        if (b.categories.stream().anyMatch(LICENSED_CATEGORIES::contains)) req.add("licence");
        if (b.sellsFood()) req.add("food_registration");
        return req;
    }

    public VerificationSummary summary(UUID businessId) {
        Business b = load(businessId);
        Map<String, String> statuses = verifications.statuses(businessId);
        Set<String> required = requiredChecks(b);
        List<CheckStatus> checks = new ArrayList<>();
        List<String> missing = new ArrayList<>();
        for (String type : required) {
            String st = statuses.getOrDefault(type, "missing");
            checks.add(new CheckStatus(type, st, true));
            if (st.equals("missing") || st.equals("rejected") || st.equals("needs_info")) missing.add(type);
        }
        if (locations.countByBusinessId(businessId) == 0) missing.add("location");
        if (b.sellsFood() && (b.foodRegNumber == null || b.hygieneRating == null || !b.allergenInfoConfirmed)) missing.add("food_safety");
        return new VerificationSummary(b.status.name(), checks, missing, missing.isEmpty() && b.status == Business.Status.draft);
    }

    @Transactional
    public VerificationSummary submitForReview(UUID businessId) {
        VerificationSummary s = summary(businessId);
        if (!s.missing().isEmpty()) {
            throw ApiException.unprocessable("checks-missing", "Finish these first: " + String.join(", ", s.missing()));
        }
        Business b = load(businessId);
        if (b.status == Business.Status.draft) b.status = Business.Status.in_review;
        evaluate(b);
        return summary(businessId);
    }

    /** Re-checks whenever any verification changes. */
    @EventListener
    @Transactional
    public void on(Events.VerificationChanged e) {
        if (e.businessId() == null) return;
        businesses.findById(e.businessId()).ifPresent(this::evaluate);
    }

    /** A payout account that can receive payouts counts as the bank check. */
    @EventListener
    @Transactional
    public void on(Events.PaymentAccountUpdated e) {
        if (!e.payoutsEnabled()) return;
        businesses.findById(e.businessId()).ifPresent(b ->
            verifications.approveAutomatically(b.ownerId, b.id, "bank", e.provider()));
    }

    void evaluate(Business b) {
        if (b.status != Business.Status.in_review) return;
        Map<String, String> statuses = verifications.statuses(b.id);
        boolean allApproved = requiredChecks(b).stream().allMatch(t -> "approved".equals(statuses.get(t)));
        if (allApproved) {
            b.status = Business.Status.live;
            b.verifiedAt = java.time.Instant.now();
            events.publishEvent(new Events.BusinessWentLive(b.id));
        }
    }

    // ---- email check ----

    public void startEmailCheck(UUID businessId) {
        Business b = load(businessId);
        if (b.email == null) throw ApiException.badRequest("email-required", "Add your business email first");
        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        redis.opsForValue().set("emailcode:" + businessId, b.email + "|" + code, Duration.ofMinutes(15));
        events.publishEvent(new Events.EmailCodeRequested(b.email, code, b.name));
    }

    @Transactional
    public void confirmEmail(UUID businessId, String code) {
        Business b = load(businessId);
        String stored = redis.opsForValue().get("emailcode:" + businessId);
        if (stored == null || !stored.equals(b.email + "|" + code)) {
            throw ApiException.badRequest("bad-code", "That code is not right or has expired");
        }
        redis.delete("emailcode:" + businessId);
        verifications.approveAutomatically(b.ownerId, businessId, "email", "plug");
    }

    // ---- phone check: a text with a code to the business number ----

    public void startPhoneCheck(UUID businessId) {
        Business b = load(businessId);
        if (b.phone == null || b.phone.isBlank()) throw ApiException.badRequest("phone-required", "Add your business phone number first");
        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        redis.opsForValue().set("phonecode:" + businessId, b.phone + "|" + code, codeTtl());
        events.publishEvent(new Events.PhoneCodeRequested(b.phone, code, b.name));
    }

    @Transactional
    public void confirmPhone(UUID businessId, String code) {
        Business b = load(businessId);
        String stored = redis.opsForValue().get("phonecode:" + businessId);
        if (stored == null || !stored.equals(b.phone + "|" + code)) {
            throw ApiException.badRequest("bad-code", "That code is not right or has expired");
        }
        redis.delete("phonecode:" + businessId);
        verifications.approveAutomatically(b.ownerId, businessId, "phone", "plug");
    }

    private Business load(UUID id) { return businesses.findById(id).orElseThrow(() -> ApiException.notFound("Business")); }

    Duration codeTtl() { return Duration.ofMinutes(15); }
}
