package com.plug.promotions.app;

import com.plug.business.app.BusinessDirectory;
import com.plug.catalog.app.CatalogService;
import com.plug.payments.app.PaymentService;
import com.plug.promotions.domain.DiscountCode;
import com.plug.promotions.domain.DiscountCodeRepository;
import com.plug.promotions.domain.Membership;
import com.plug.promotions.domain.MembershipPlan;
import com.plug.promotions.domain.MembershipPlanRepository;
import com.plug.promotions.domain.MembershipRepository;
import com.plug.promotions.domain.PackagePurchase;
import com.plug.promotions.domain.PackagePurchaseRepository;
import com.plug.promotions.domain.ServicePackage;
import com.plug.promotions.domain.ServicePackageRepository;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import com.plug.shared.money.Money;
import com.plug.shared.spi.CustomerRelationship;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Discount codes (B38, C32), packages and memberships (B40, C33). */
@Service
public class PromotionService {

    public record Quote(UUID discountCodeId, String code, long discount, String label) {}

    public record CodeView(UUID id, UUID businessId, String code, String type, long value, long minSpend, String appliesTo,
                           String audience, Instant startsAt, Instant endsAt, Integer maxUses, int uses, boolean active) {}

    public record CodeInput(String code, String type, Long value, Long minSpend, String appliesTo, String audience,
                            Instant startsAt, Instant endsAt, Integer maxUses, Boolean active) {}

    public record SavedCodeView(CodeView code, String businessName, String businessSlug, String description) {}

    public record PackageView(UUID id, UUID businessId, String name, String description, UUID serviceId, String serviceName,
                              int sessions, long price, String currency, int validDays, long perSession, long saving, boolean active,
                              int sold) {}

    public record PackageInput(String name, String description, UUID serviceId, Integer sessions, Long price, Integer validDays, Boolean active) {}

    public record PurchaseView(UUID id, PackageView pkg, int sessionsLeft, String status, Instant expiresAt) {}

    public record PlanView(UUID id, UUID businessId, String name, String description, String interval, long price,
                           String currency, Map<String, Object> includes, boolean active, int members) {}

    public record PlanInput(String name, String description, String interval, Long price, Map<String, Object> includes, Boolean active) {}

    public record MembershipView(UUID id, PlanView plan, String status, int sessionsUsed, Instant currentPeriodEnd) {}

    /** What a membership gives on a booking. */
    public record Benefit(UUID membershipId, boolean coversFully, int discountPercent) {}

    private final DiscountCodeRepository codes;
    private final ServicePackageRepository packages;
    private final PackagePurchaseRepository purchases;
    private final MembershipPlanRepository plans;
    private final MembershipRepository memberships;
    private final BusinessDirectory directory;
    private final CatalogService catalog;
    private final PaymentService payments;
    private final List<CustomerRelationship> relationships;
    private final JdbcClient jdbc;

    public PromotionService(DiscountCodeRepository codes, ServicePackageRepository packages, PackagePurchaseRepository purchases,
                            MembershipPlanRepository plans, MembershipRepository memberships, BusinessDirectory directory,
                            CatalogService catalog, PaymentService payments, List<CustomerRelationship> relationships, JdbcClient jdbc) {
        this.codes = codes;
        this.packages = packages;
        this.purchases = purchases;
        this.plans = plans;
        this.memberships = memberships;
        this.directory = directory;
        this.catalog = catalog;
        this.payments = payments;
        this.relationships = relationships;
        this.jdbc = jdbc;
    }

    // ---------------------------------------------------------------- codes

    static String normalise(String code) { return code == null ? null : code.trim().toUpperCase(Locale.ROOT).replaceAll("\\s+", ""); }

    /**
     * Prices a code without using it up.
     * @param scope services | food | products
     */
    public Quote quote(UUID businessId, UUID customerId, String rawCode, long subtotal, String scope) {
        String code = normalise(rawCode);
        DiscountCode d = codes.findByBusinessIdAndCode(businessId, code)
            .orElseThrow(() -> ApiException.unprocessable("code-invalid", "That code does not work here"));
        Instant now = Instant.now();
        if (!d.active || d.startsAt.isAfter(now)) throw ApiException.unprocessable("code-invalid", "That code does not work here");
        if (d.endsAt != null && !d.endsAt.isAfter(now)) throw ApiException.unprocessable("code-expired", "That code has ended");
        if (d.maxUses != null && d.uses >= d.maxUses) throw ApiException.unprocessable("code-used-up", "That code has been used up");
        if (!"all".equals(d.appliesTo) && !d.appliesTo.equals(scope)) {
            throw ApiException.unprocessable("code-not-applicable", "That code is for " + d.appliesTo + " only");
        }
        if (subtotal < d.minSpend) throw ApiException.unprocessable("code-min-spend", "Spend at least " + d.minSpend + " to use this code");
        if (d.audience == DiscountCode.Audience.first_visit) {
            if (customerId == null) throw ApiException.unprocessable("sign-in-required", "Sign in to use this code");
            int visits = relationships.stream().mapToInt(r -> r.visits(businessId, customerId)).sum();
            if (visits > 0) throw ApiException.unprocessable("code-first-visit", "That code is for first visits");
        }
        if (d.audience == DiscountCode.Audience.followers) {
            if (customerId == null || relationships.stream().noneMatch(r -> r.follows(businessId, customerId))) {
                throw ApiException.unprocessable("code-followers", "Follow this business to use that code");
            }
        }
        long discount = d.discountOn(subtotal);
        String label = d.type == DiscountCode.Type.percent ? d.value + "% off" : "Code " + d.code;
        return new Quote(d.id, d.code, discount, label);
    }

    /** Uses a code up. Atomic, so a code with max_uses can never be used more often than allowed. */
    @Transactional
    public void redeem(UUID codeId, UUID customerId, String payableType, UUID payableId, long amount) {
        int updated = jdbc.sql("UPDATE discount_code SET uses = uses + 1 WHERE id = :id AND (max_uses IS NULL OR uses < max_uses)")
            .param("id", codeId).update();
        if (updated == 0) throw ApiException.unprocessable("code-used-up", "That code has just been used up");
        jdbc.sql("""
            INSERT INTO discount_redemption (discount_code_id, customer_id, payable_type, payable_id, amount)
            VALUES (:c, :u, :t, :p, :a) ON CONFLICT DO NOTHING""")
            .param("c", codeId).param("u", customerId).param("t", payableType).param("p", payableId).param("a", amount).update();
    }

    /** Gives a code use back when a booking or order is abandoned before payment. */
    @Transactional
    public void release(String payableType, UUID payableId) {
        jdbc.sql("""
            WITH r AS (DELETE FROM discount_redemption WHERE payable_type = :t AND payable_id = :p RETURNING discount_code_id)
            UPDATE discount_code SET uses = greatest(uses - 1, 0) WHERE id IN (SELECT discount_code_id FROM r)""")
            .param("t", payableType).param("p", payableId).update();
    }

    public List<CodeView> codes(UUID businessId) {
        return codes.findByBusinessIdOrderByCreatedAtDesc(businessId).stream().map(PromotionService::view).toList();
    }

    @Transactional
    public CodeView saveCode(UUID businessId, UUID id, CodeInput in) {
        DiscountCode d = id == null ? new DiscountCode()
            : codes.findById(id).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Code"));
        d.businessId = businessId;
        if (in.code() != null) {
            String c = normalise(in.code());
            if (!c.matches("[A-Z0-9]{3,20}")) throw ApiException.badRequest("bad-code", "Codes are 3 to 20 letters or numbers");
            codes.findByBusinessIdAndCode(businessId, c).filter(o -> !o.id.equals(d.id))
                .ifPresent(o -> { throw ApiException.conflict("code-exists", "You already have that code"); });
            d.code = c;
        }
        if (in.type() != null) d.type = DiscountCode.Type.valueOf(in.type());
        if (in.value() != null) d.value = in.value();
        if (in.minSpend() != null) d.minSpend = in.minSpend();
        if (in.appliesTo() != null) d.appliesTo = in.appliesTo();
        if (in.audience() != null) d.audience = DiscountCode.Audience.valueOf(in.audience());
        if (in.startsAt() != null) d.startsAt = in.startsAt();
        if (in.endsAt() != null) d.endsAt = in.endsAt();
        if (in.maxUses() != null) d.maxUses = in.maxUses() <= 0 ? null : in.maxUses();
        if (in.active() != null) d.active = in.active();
        if (d.code == null || d.type == null || d.value <= 0) throw ApiException.badRequest("validation", "Code, type and value are required");
        if (d.type == DiscountCode.Type.percent && d.value > 100) throw ApiException.badRequest("bad-value", "A percentage cannot be over 100");
        return view(codes.save(d));
    }

    /** C32: a customer types a code they saw on a story; it is saved for checkout. */
    @Transactional
    public SavedCodeView saveForCustomer(UUID customerId, String rawCode, String businessSlug) {
        String code = normalise(rawCode);
        List<DiscountCode> matches = codes.findByCodeAndActiveTrue(code);
        if (businessSlug != null) {
            UUID businessId = directory.findBySlug(businessSlug).map(BusinessDirectory.BusinessInfo::id).orElse(null);
            matches = matches.stream().filter(d -> d.businessId.equals(businessId)).toList();
        }
        if (matches.isEmpty()) throw ApiException.unprocessable("code-invalid", "We could not find that code");
        if (matches.size() > 1) throw ApiException.unprocessable("code-ambiguous", "Several businesses use that code. Add it from their page.");
        DiscountCode d = matches.get(0);
        if (d.endsAt != null && d.endsAt.isBefore(Instant.now())) throw ApiException.unprocessable("code-expired", "That code has ended");
        jdbc.sql("INSERT INTO saved_code (customer_id, discount_code_id) VALUES (:u, :d) ON CONFLICT DO NOTHING")
            .param("u", customerId).param("d", d.id).update();
        return saved(d);
    }

    public List<SavedCodeView> savedCodes(UUID customerId) {
        List<UUID> ids = jdbc.sql("SELECT discount_code_id FROM saved_code WHERE customer_id = :u ORDER BY created_at DESC")
            .param("u", customerId).query(UUID.class).list();
        return codes.findAllById(ids).stream().filter(d -> d.active).map(this::saved).toList();
    }

    /**
     * Live codes open to everyone (or to followers) at the given businesses: the "From businesses you follow"
     * list on C32. First-visit codes are left out because they only work once and are shown at checkout.
     */
    public List<SavedCodeView> publicOffers(List<UUID> businessIds) {
        if (businessIds.isEmpty()) return List.of();
        Instant now = Instant.now();
        return codes.findByBusinessIdInAndActiveTrueOrderByCreatedAtDesc(businessIds).stream()
            .filter(d -> d.audience != DiscountCode.Audience.first_visit)
            .filter(d -> !d.startsAt.isAfter(now) && (d.endsAt == null || d.endsAt.isAfter(now)))
            .filter(d -> d.maxUses == null || d.uses < d.maxUses)
            .limit(20).map(this::saved).toList();
    }

    private SavedCodeView saved(DiscountCode d) {
        var b = directory.get(d.businessId);
        String desc = (d.type == DiscountCode.Type.percent ? d.value + "% off" : Money.display(d.value, b.currency()) + " off")
            + (d.minSpend > 0 ? " when you spend " + Money.display(d.minSpend, b.currency()) : "")
            + (d.audience == DiscountCode.Audience.first_visit ? ", first visit" : "");
        return new SavedCodeView(view(d), b.name(), b.slug(), desc);
    }

    // ---------------------------------------------------------------- packages

    public List<PackageView> packages(UUID businessId, boolean activeOnly) {
        return packages.findByBusinessIdOrderByCreatedAtDesc(businessId).stream().filter(p -> !activeOnly || p.active).map(this::view).toList();
    }

    @Transactional
    public PackageView savePackage(UUID businessId, UUID id, PackageInput in) {
        ServicePackage p = id == null ? new ServicePackage()
            : packages.findById(id).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Package"));
        p.businessId = businessId;
        p.currency = directory.get(businessId).currency();
        if (in.name() != null) p.name = in.name();
        if (in.description() != null) p.description = in.description();
        if (in.serviceId() != null) {
            if (!catalog.service(in.serviceId()).businessId().equals(businessId)) throw ApiException.badRequest("bad-service", "Unknown service");
            p.serviceId = in.serviceId();
        }
        if (in.sessions() != null) p.sessions = in.sessions();
        if (in.price() != null) p.price = in.price();
        if (in.validDays() != null) p.validDays = in.validDays();
        if (in.active() != null) p.active = in.active();
        if (p.name == null || p.serviceId == null || p.sessions <= 0) throw ApiException.badRequest("validation", "Name, service and sessions are required");
        return view(packages.save(p));
    }

    @Transactional
    public PaymentService.PaymentView buyPackage(UUID packageId, UUID customerId, String returnUrl) {
        ServicePackage p = packages.findById(packageId).filter(x -> x.active).orElseThrow(() -> ApiException.notFound("Package"));
        PackagePurchase pp = new PackagePurchase();
        pp.packageId = p.id;
        pp.customerId = customerId;
        pp.sessionsLeft = p.sessions;
        pp.expiresAt = Instant.now().plus(Duration.ofDays(p.validDays));
        purchases.saveAndFlush(pp);
        return payments.createPayment(new PaymentService.CreatePayment(p.businessId, customerId, "package", pp.id, "full",
            p.price, p.currency, p.name, returnUrl, Map.of()));
    }

    public List<PurchaseView> myPackages(UUID customerId) {
        return purchases.findByCustomerIdOrderByCreatedAtDesc(customerId).stream()
            .filter(pp -> !"pending_payment".equals(pp.status))
            .map(pp -> new PurchaseView(pp.id, packages.findById(pp.packageId).map(this::view).orElse(null), pp.sessionsLeft, pp.status, pp.expiresAt))
            .toList();
    }

    /** Uses one session of a package for a booking. Atomic. */
    @Transactional
    public void consumeSession(UUID purchaseId, UUID customerId, UUID serviceId) {
        PackagePurchase pp = purchases.findById(purchaseId).filter(x -> x.customerId.equals(customerId))
            .orElseThrow(() -> ApiException.notFound("Package"));
        ServicePackage p = packages.findById(pp.packageId).orElseThrow();
        if (!p.serviceId.equals(serviceId)) throw ApiException.unprocessable("package-wrong-service", "That package is for a different service");
        int updated = jdbc.sql("""
            UPDATE package_purchase SET sessions_left = sessions_left - 1,
                   status = CASE WHEN sessions_left - 1 = 0 THEN 'used' ELSE status END
            WHERE id = :id AND status = 'active' AND sessions_left > 0 AND expires_at > now()""")
            .param("id", purchaseId).update();
        if (updated == 0) throw ApiException.unprocessable("package-empty", "No sessions left on that package");
    }

    @Transactional
    public void restoreSession(UUID purchaseId) {
        jdbc.sql("""
            UPDATE package_purchase SET sessions_left = sessions_left + 1, status = 'active'
            WHERE id = :id AND status IN ('active','used') AND expires_at > now()""").param("id", purchaseId).update();
    }

    // ---------------------------------------------------------------- memberships

    public List<PlanView> plans(UUID businessId, boolean activeOnly) {
        List<MembershipPlan> list = plans.findByBusinessIdOrderByCreatedAtDesc(businessId).stream().filter(p -> !activeOnly || p.active).toList();
        Map<UUID, Long> counts = new HashMap<>();
        memberships.findByPlanIdIn(list.stream().map(p -> p.id).toList()).stream()
            .filter(m -> "active".equals(m.status)).forEach(m -> counts.merge(m.planId, 1L, Long::sum));
        return list.stream().map(p -> view(p, counts.getOrDefault(p.id, 0L).intValue())).toList();
    }

    @Transactional
    public PlanView savePlan(UUID businessId, UUID id, PlanInput in) {
        var b = directory.get(businessId);
        if (!b.isPro()) throw ApiException.unprocessable("pro-required", "Memberships need Kerbstall Pro");
        MembershipPlan p = id == null ? new MembershipPlan()
            : plans.findById(id).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Plan"));
        p.businessId = businessId;
        p.currency = b.currency();
        if (in.name() != null) p.name = in.name();
        if (in.description() != null) p.description = in.description();
        if (in.interval() != null) p.interval = in.interval();
        if (in.price() != null) p.price = in.price();
        if (in.includes() != null) p.includes = new HashMap<>(in.includes());
        if (in.active() != null) p.active = in.active();
        if (p.name == null || p.interval == null || p.price <= 0) throw ApiException.badRequest("validation", "Name, interval and price are required");
        return view(plans.save(p), 0);
    }

    @Transactional
    public PaymentService.PaymentView subscribe(UUID planId, UUID customerId, String returnUrl) {
        MembershipPlan p = plans.findById(planId).filter(x -> x.active).orElseThrow(() -> ApiException.notFound("Plan"));
        Membership m = new Membership();
        m.customerId = customerId;
        m.planId = p.id;
        memberships.saveAndFlush(m);
        return payments.startSubscription(p.businessId, customerId, m.id, "membership", p.name, p.price, p.currency, p.interval, returnUrl, false);
    }

    @Transactional
    public void cancelMembership(UUID membershipId, UUID customerId) {
        Membership m = memberships.findById(membershipId).filter(x -> x.customerId.equals(customerId)).orElseThrow(() -> ApiException.notFound("Membership"));
        MembershipPlan p = plans.findById(m.planId).orElseThrow();
        if (m.providerSubscriptionId != null) payments.cancelSubscription(p.businessId, m.providerSubscriptionId, false);
        m.status = "cancelled";
    }

    public List<MembershipView> myMemberships(UUID customerId) {
        return memberships.findByCustomerIdOrderByCreatedAtDesc(customerId).stream()
            .filter(m -> !"pending".equals(m.status))
            .map(m -> new MembershipView(m.id, plans.findById(m.planId).map(p -> view(p, 0)).orElse(null), m.status, m.sessionsUsed, m.currentPeriodEnd))
            .toList();
    }

    /** Best membership benefit for a booking, if the customer has one with this business. */
    public Optional<Benefit> benefit(UUID businessId, UUID customerId, UUID serviceId) {
        if (customerId == null) return Optional.empty();
        for (Membership m : memberships.findByCustomerIdOrderByCreatedAtDesc(customerId)) {
            if (!"active".equals(m.status)) continue;
            MembershipPlan p = plans.findById(m.planId).orElse(null);
            if (p == null || !p.businessId.equals(businessId)) continue;
            boolean session = p.covers(serviceId) && m.sessionsUsed < p.sessionsPerInterval();
            if (session || p.discountPercent() > 0) return Optional.of(new Benefit(m.id, session, p.discountPercent()));
        }
        return Optional.empty();
    }

    @Transactional
    public void useMembershipSession(UUID membershipId) {
        jdbc.sql("UPDATE membership SET sessions_used = sessions_used + 1 WHERE id = :id").param("id", membershipId).update();
    }

    // ---------------------------------------------------------------- events

    @EventListener
    @Transactional
    public void on(Events.PaymentSucceeded e) {
        if ("package".equals(e.payableType())) {
            purchases.findById(e.payableId()).filter(p -> "pending_payment".equals(p.status)).ifPresent(p -> p.status = "active");
        }
    }

    @EventListener
    @Transactional
    public void on(Events.SubscriptionUpdated e) {
        Optional<Membership> m = memberships.findByProviderSubscriptionId(e.providerSubscriptionId());
        if (m.isEmpty() && "membership".equals(e.metadata().get("kind")) && e.metadata().get("reference_id") != null) {
            m = memberships.findById(UUID.fromString(e.metadata().get("reference_id")));
        }
        m.ifPresent(x -> {
            x.providerSubscriptionId = e.providerSubscriptionId();
            String status = switch (e.status()) {
                case "active", "trialing" -> "active";
                case "past_due", "unpaid", "incomplete" -> "past_due";
                default -> "cancelled";
            };
            // A new billing period resets the sessions included in the plan.
            if (e.currentPeriodEnd() != null && (x.currentPeriodEnd == null || e.currentPeriodEnd().isAfter(x.currentPeriodEnd))) {
                x.sessionsUsed = 0;
                x.currentPeriodEnd = e.currentPeriodEnd();
            }
            x.status = status;
        });
    }

    // ---------------------------------------------------------------- views

    static CodeView view(DiscountCode d) {
        return new CodeView(d.id, d.businessId, d.code, d.type.name(), d.value, d.minSpend, d.appliesTo, d.audience.name(),
            d.startsAt, d.endsAt, d.maxUses, d.uses, d.active);
    }

    PackageView view(ServicePackage p) {
        var s = catalog.findService(p.serviceId).orElse(null);
        long single = s == null ? 0 : s.price();
        return new PackageView(p.id, p.businessId, p.name, p.description, p.serviceId, s == null ? null : s.name(), p.sessions,
            p.price, p.currency, p.validDays, p.sessions == 0 ? 0 : p.price / p.sessions, Math.max(0, single * p.sessions - p.price), p.active,
            p.id == null ? 0 : jdbc.sql("SELECT count(*) FROM package_purchase WHERE package_id = :p AND status <> 'pending_payment'")
                .param("p", p.id).query(Integer.class).single());
    }

    static PlanView view(MembershipPlan p, int members) {
        return new PlanView(p.id, p.businessId, p.name, p.description, p.interval, p.price, p.currency, p.includes, p.active, members);
    }
}
