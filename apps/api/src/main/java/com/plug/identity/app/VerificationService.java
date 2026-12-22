package com.plug.identity.app;

import com.plug.identity.domain.Verification;
import com.plug.identity.domain.VerificationRepository;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import com.plug.shared.money.Country;
import com.plug.shared.storage.StorageService;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Verification checks for customers (phone only) and businesses (phone, email, ID document, selfie, address, payout
 * bank, licences, and for food sellers the council registration). The business module decides which checks are
 * required to go live; this service stores and decides them.
 */
@Service
public class VerificationService {

    public record VerificationView(UUID id, UUID businessId, String type, String status, String provider, String notes,
                                   List<String> documents, Map<String, Object> details, Instant submittedAt, Instant decidedAt) {}

    public record Submission(String type, List<String> documents, Map<String, Object> details) {}

    private final VerificationRepository repo;
    private final Map<String, IdentityCheckProvider> providers;
    private final ApplicationEventPublisher events;
    private final StorageService storage;

    public VerificationService(VerificationRepository repo, List<IdentityCheckProvider> providers,
                               ApplicationEventPublisher events, StorageService storage) {
        this.repo = repo;
        this.providers = providers.stream().collect(Collectors.toMap(IdentityCheckProvider::name, Function.identity()));
        this.events = events;
        this.storage = storage;
    }

    public List<VerificationView> forBusiness(UUID businessId) {
        return latestPerType(repo.findByBusinessIdOrderBySubmittedAtDesc(businessId)).stream().map(this::view).toList();
    }

    /** Latest status of each check type for a business. */
    public Map<String, String> statuses(UUID businessId) {
        Map<String, String> out = new HashMap<>();
        latestPerType(repo.findByBusinessIdOrderBySubmittedAtDesc(businessId)).forEach(v -> out.put(v.type.name(), v.status.name()));
        return out;
    }

    /** Records a check that the platform itself confirmed (phone OTP, email link, payout account). */
    @Transactional
    public void approveAutomatically(UUID userId, UUID businessId, String type, String provider) {
        Verification v = current(businessId, Verification.Type.valueOf(type)).orElseGet(Verification::new);
        if (v.status == Verification.Status.approved) return;
        v.userId = userId;
        v.businessId = businessId;
        v.type = Verification.Type.valueOf(type);
        v.provider = provider;
        v.status = Verification.Status.approved;
        v.decidedAt = Instant.now();
        repo.save(v);
        events.publishEvent(new Events.VerificationChanged(businessId, userId, type, "approved"));
    }

    /** Documents a person reviews: licences, food registration, proof of address. */
    @Transactional
    public VerificationView submit(UUID userId, UUID businessId, Submission s) {
        Verification.Type type = Verification.Type.valueOf(s.type());
        if (EnumSet.of(Verification.Type.phone, Verification.Type.email, Verification.Type.bank,
                Verification.Type.id_document, Verification.Type.selfie).contains(type)) {
            throw ApiException.badRequest("not-submittable", type + " is verified automatically");
        }
        for (String doc : s.documents()) {
            if (!doc.startsWith("private/")) throw ApiException.badRequest("bad-document", "Upload documents with purpose licence or food_registration");
        }
        Verification v = new Verification();
        v.userId = userId;
        v.businessId = businessId;
        v.type = type;
        v.provider = "manual";
        v.documents = new ArrayList<>(s.documents());
        v.details = s.details() == null ? new HashMap<>() : new HashMap<>(s.details());
        repo.save(v);
        events.publishEvent(new Events.VerificationChanged(businessId, userId, type.name(), "pending"));
        return view(v);
    }

    /** Starts the ID document + selfie check with the provider for the business's country. */
    @Transactional
    public IdentityCheckProvider.Session startIdCheck(UUID userId, UUID businessId, String country, String returnUrl) {
        IdentityCheckProvider p = providers.get(Country.of(country).identityProvider);
        if (p == null) throw new IllegalStateException("No identity provider for " + country);
        IdentityCheckProvider.Session session = p.start(userId, businessId, country, returnUrl);
        for (Verification.Type t : List.of(Verification.Type.id_document, Verification.Type.selfie)) {
            Verification v = new Verification();
            v.userId = userId;
            v.businessId = businessId;
            v.type = t;
            v.provider = p.name();
            v.providerRef = t == Verification.Type.id_document ? session.providerRef() : session.providerRef() + ":selfie";
            repo.save(v);
        }
        return session;
    }

    /** Applies a provider webhook. Both the document and selfie rows move together. */
    @Transactional
    public boolean applyProviderWebhook(String providerName, String rawBody, Map<String, String> headers) {
        IdentityCheckProvider p = providers.get(providerName);
        if (p == null) throw ApiException.notFound("Provider");
        Optional<IdentityCheckProvider.Result> result = p.parseWebhook(rawBody, headers);
        if (result.isEmpty()) return false;
        IdentityCheckProvider.Result r = result.get();
        if (r.outcome() == IdentityCheckProvider.Outcome.processing) return true;
        for (String ref : List.of(r.providerRef(), r.providerRef() + ":selfie")) {
            repo.findByProviderAndProviderRef(providerName, ref).ifPresent(v -> {
                if (v.status == Verification.Status.approved) return;
                v.status = Verification.Status.valueOf(r.outcome().name());
                v.notes = r.reason();
                v.decidedAt = Instant.now();
                events.publishEvent(new Events.VerificationChanged(v.businessId, v.userId, v.type.name(), v.status.name()));
            });
        }
        return true;
    }

    // ---- admin review queue ----

    public record QueueItem(VerificationView verification, List<String> documentUrls) {}

    public List<QueueItem> queue(int limit) {
        return repo.findByStatusInOrderBySubmittedAtAsc(EnumSet.of(Verification.Status.pending, Verification.Status.needs_info),
                PageRequest.of(0, limit)).stream()
            .filter(v -> "manual".equals(v.provider))
            .map(v -> new QueueItem(view(v), v.documents.stream().map(d -> storage.signedDownload(d, Duration.ofMinutes(15))).toList()))
            .toList();
    }

    @Transactional
    public VerificationView decide(UUID verificationId, String status, String notes, UUID reviewerId) {
        Verification v = repo.findById(verificationId).orElseThrow(() -> ApiException.notFound("Verification"));
        v.status = Verification.Status.valueOf(status);
        v.notes = notes;
        v.reviewerId = reviewerId;
        v.decidedAt = Instant.now();
        events.publishEvent(new Events.VerificationChanged(v.businessId, v.userId, v.type.name(), v.status.name()));
        return view(v);
    }

    private Optional<Verification> current(UUID businessId, Verification.Type type) {
        return repo.findByBusinessIdOrderBySubmittedAtDesc(businessId).stream().filter(v -> v.type == type).findFirst();
    }

    private static List<Verification> latestPerType(List<Verification> newestFirst) {
        Map<Verification.Type, Verification> seen = new java.util.LinkedHashMap<>();
        for (Verification v : newestFirst) {
            Verification prev = seen.get(v.type);
            // An approved check stays approved even if a later resubmission is pending.
            if (prev == null || (prev.status != Verification.Status.approved && v.status == Verification.Status.approved)) seen.put(v.type, v);
        }
        return new ArrayList<>(seen.values());
    }

    VerificationView view(Verification v) {
        return new VerificationView(v.id, v.businessId, v.type.name(), v.status.name(), v.provider, v.notes, v.documents,
            v.details, v.submittedAt, v.decidedAt);
    }

    @org.springframework.stereotype.Component
    static class VerificationData implements com.plug.shared.gdpr.PersonalDataContributor {
        private final VerificationRepository repo;
        VerificationData(VerificationRepository repo) { this.repo = repo; }
        @Override public String section() { return "verifications"; }
        @Override public Object export(UUID userId) {
            return repo.findByUserId(userId).stream().map(v -> Map.of("type", v.type, "status", v.status, "submittedAt", v.submittedAt)).toList();
        }
        @Override @Transactional public void erase(UUID userId) {
            // Documents are deleted; the decision record is kept (anti-fraud, 6 years) without the files.
            repo.findByUserId(userId).forEach(v -> { v.documents = List.of(); v.details = new HashMap<>(); });
        }
    }
}
