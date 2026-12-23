package com.plug.payments.app;

import com.plug.business.app.BusinessDirectory;
import com.plug.identity.app.UserService;
import com.plug.payments.domain.Payment;
import com.plug.payments.domain.PaymentAccount;
import com.plug.payments.domain.PaymentAccountRepository;
import com.plug.payments.domain.PaymentRepository;
import com.plug.payments.domain.Payout;
import com.plug.payments.domain.PayoutRepository;
import com.plug.payments.domain.Refund;
import com.plug.payments.domain.RefundRepository;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import com.plug.shared.web.CursorPage;
import io.micrometer.core.instrument.MeterRegistry;
import java.sql.Timestamp;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Money in and out. Payments are created here and only ever change state from verified, de-duplicated webhooks.
 * Other modules react to {@link Events.PaymentSucceeded} and friends.
 */
@Service
public class PaymentService {
    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);

    public record CreatePayment(UUID businessId, UUID customerId, String payableType, UUID payableId, String purpose,
                                long amount, String currency, String description, String returnUrl, Map<String, String> metadata) {}

    public record PaymentView(UUID id, String status, String provider, String method, long amount, long refundedAmount,
                              long fee, String currency, String purpose, String payableType, UUID payableId,
                              String clientSecret, String checkoutUrl, Instant createdAt) {}

    public record AccountView(String provider, String status, boolean chargesEnabled, boolean payoutsEnabled,
                              boolean payByBankEnabled, String bankName, String bankLast4, String accountName, String payoutSchedule) {}

    public record RefundView(UUID id, long amount, String currency, String status, String reason, Instant createdAt) {}

    public record PayoutView(UUID id, long amount, String currency, String status, LocalDate arrivalDate, Instant createdAt) {}

    public record MoneySummary(String currency, long today, long thisWeek, long lastWeek, long available, PayoutView nextPayout,
                               List<PayoutView> payouts, List<AccountView> accounts, boolean cashEnabled) {}

    public record TransactionDetail(PaymentView payment, List<RefundView> refunds) {}

    public record Onboarding(AccountView account, String onboardingUrl) {}

    public enum WebhookResult { processed, duplicate, ignored }

    private final PaymentRepository payments;
    private final PaymentAccountRepository accounts;
    private final RefundRepository refunds;
    private final PayoutRepository payouts;
    private final PaymentProviders providers;
    private final BusinessDirectory directory;
    private final UserService users;
    private final ApplicationEventPublisher events;
    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final MeterRegistry metrics;
    private final int feeBpsFree;
    private final int feeBpsPro;
    private final String webUrl;

    public PaymentService(PaymentRepository payments, PaymentAccountRepository accounts, RefundRepository refunds,
                          PayoutRepository payouts, PaymentProviders providers, BusinessDirectory directory, UserService users,
                          ApplicationEventPublisher events, JdbcClient jdbc, PlatformTransactionManager txm,
                          MeterRegistry metrics,
                          @Value("${plug.payments.platform-fee-bps.free}") int feeBpsFree,
                          @Value("${plug.payments.platform-fee-bps.pro}") int feeBpsPro,
                          @Value("${plug.public-web-url}") String webUrl) {
        this.payments = payments;
        this.accounts = accounts;
        this.refunds = refunds;
        this.payouts = payouts;
        this.providers = providers;
        this.directory = directory;
        this.users = users;
        this.events = events;
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(txm);
        this.metrics = metrics;
        this.feeBpsFree = feeBpsFree;
        this.feeBpsPro = feeBpsPro;
        this.webUrl = webUrl;
    }

    /** Kerbstall's cut per plan in basis points, shown on B23. */
    public Map<String, Integer> platformFeeBps() { return Map.of("free", feeBpsFree, "pro", feeBpsPro); }

    public long platformFee(String plan, long amount) {
        int bps = "pro".equals(plan) ? feeBpsPro : feeBpsFree;
        return Math.floorDiv(amount * bps + 5_000, 10_000);
    }

    // ---------------------------------------------------------------- create

    /**
     * Creates a payment with the business's provider. Deliberately not one transaction: the provider call happens
     * between two short transactions so no database lock is held while waiting on the network.
     */
    public PaymentView createPayment(CreatePayment c) {
        var business = directory.get(c.businessId());
        PaymentAccount account = chargeableAccount(c.businessId(), business.country());
        PaymentProvider provider = providers.get(account.provider);
        var contact = c.customerId() == null ? null : users.contact(c.customerId()).orElse(null);
        long fee = platformFee(business.plan(), c.amount());

        Payment p = tx.execute(s -> {
            Payment n = new Payment();
            n.businessId = c.businessId();
            n.customerId = c.customerId();
            n.payableType = c.payableType();
            n.payableId = c.payableId();
            n.purpose = c.purpose();
            n.provider = provider.name();
            n.amount = c.amount();
            n.fee = fee;
            n.currency = c.currency();
            n.customerEmail = contact == null ? null : contact.email();
            return payments.save(n);
        });

        Map<String, String> meta = new HashMap<>(c.metadata() == null ? Map.of() : c.metadata());
        meta.put("payment_id", p.id.toString());
        meta.put("payable_type", c.payableType());
        meta.put("payable_id", c.payableId().toString());
        meta.put("business_id", c.businessId().toString());
        String email = guestEmail(contact);
        String stripeCustomer = "stripe".equals(provider.name()) && c.customerId() != null
            ? users.stripeCustomerId(c.customerId()).orElse(null) : null;
        try {
            PaymentProvider.ProviderPayment res = provider.createPayment(new PaymentProvider.PaymentRequest(
                p.id, account.providerAccountId, c.amount(), c.currency(), fee, email,
                contact == null ? null : contact.phone(), contact == null ? null : contact.name(), stripeCustomer,
                c.description(), c.returnUrl() != null ? c.returnUrl() : webUrl + "/pay/return?payment=" + p.id,
                account.payByBankEnabled, meta));
            return tx.execute(s -> {
                Payment saved = payments.findById(p.id).orElseThrow();
                saved.providerRef = res.ref();
                saved.clientSecret = res.clientSecret();
                saved.checkoutUrl = res.checkoutUrl();
                return view(saved);
            });
        } catch (RuntimeException e) {
            log.warn("Payment provider {} failed to create payment: {}", provider.name(), e.getClass().getSimpleName());
            tx.executeWithoutResult(s -> payments.findById(p.id).ifPresent(f -> {
                f.status = Payment.Status.failed;
                f.failureReason = "provider_unavailable";
            }));
            throw new ApiException(HttpStatus.BAD_GATEWAY, "payment-provider-unavailable",
                "We could not reach the payment provider. Try again in a moment.");
        }
    }

    private static String guestEmail(UserService.UserContact contact) {
        if (contact != null && contact.email() != null) return contact.email();
        if (contact != null && contact.phone() != null) return contact.phone().replace("+", "") + "@guest.kerbstall.com";
        return "guest@kerbstall.com";
    }

    /** Cash or other in-person payment recorded by the business. Counts as succeeded straight away. */
    @Transactional
    public PaymentView recordCash(UUID businessId, UUID customerId, String payableType, UUID payableId, long amount, String currency) {
        var business = directory.get(businessId);
        if (!business.cashEnabled()) throw ApiException.unprocessable("cash-disabled", "Turn on cash payments in Payments first");
        if (amount <= 0) throw ApiException.badRequest("bad-amount", "Amount must be more than zero");
        Payment p = new Payment();
        p.businessId = businessId;
        p.customerId = customerId;
        p.payableType = payableType;
        p.payableId = payableId;
        p.purpose = "balance";
        p.provider = "cash";
        p.method = "cash";
        p.amount = amount;
        p.currency = currency;
        p.status = Payment.Status.succeeded;
        payments.save(p);
        events.publishEvent(new Events.PaymentSucceeded(p.id, businessId, payableType, payableId, amount, currency, p.purpose));
        return view(p);
    }

    // ---------------------------------------------------------------- webhooks

    /**
     * Verifies, stores and applies a webhook exactly once. The same event delivered twice changes state once:
     * the second delivery waits on the row lock, then sees {@code processed_at} and does nothing.
     */
    public WebhookResult handleWebhook(String providerName, String rawBody, Map<String, String> headers) {
        PaymentProvider provider = providers.get(providerName);
        if (!provider.verifyWebhook(rawBody, headers)) {
            metrics.counter("plug.webhooks.rejected", "provider", providerName).increment();
            throw new SecurityException("webhook signature invalid");
        }
        PaymentProvider.ProviderEvent ev = provider.parseEvent(rawBody);
        String eventId = providerName + ":" + ev.eventId();
        try {
            WebhookResult result = tx.execute(s -> {
                jdbc.sql("""
                    INSERT INTO webhook_event (provider, event_id, type, payload) VALUES (:p, :e, :t, CAST(:b AS jsonb))
                    ON CONFLICT (event_id) DO NOTHING""")
                    .param("p", providerName).param("e", eventId).param("t", ev.type()).param("b", rawBody).update();
                Timestamp processed = jdbc.sql("SELECT processed_at FROM webhook_event WHERE event_id = :e FOR UPDATE")
                    .param("e", eventId).query(Timestamp.class).optional().orElse(null);
                if (processed != null) return WebhookResult.duplicate;
                boolean applied = apply(providerName, ev);
                jdbc.sql("UPDATE webhook_event SET processed_at = now(), attempts = attempts + 1, error = NULL WHERE event_id = :e")
                    .param("e", eventId).update();
                return applied ? WebhookResult.processed : WebhookResult.ignored;
            });
            metrics.counter("plug.webhooks", "provider", providerName, "result", result.name()).increment();
            return result;
        } catch (RuntimeException e) {
            metrics.counter("plug.webhooks.failed", "provider", providerName).increment();
            tx.executeWithoutResult(s -> jdbc.sql("""
                    INSERT INTO webhook_event (provider, event_id, type, payload, attempts, error)
                    VALUES (:p, :e, :t, CAST(:b AS jsonb), 1, :err)
                    ON CONFLICT (event_id) DO UPDATE SET attempts = webhook_event.attempts + 1, error = EXCLUDED.error""")
                .param("p", providerName).param("e", eventId).param("t", ev.type()).param("b", rawBody)
                .param("err", e.getClass().getSimpleName() + ": " + e.getMessage()).update());
            throw e;
        }
    }

    /** A delivered webhook that has not been processed yet, usually because applying it failed. */
    public record StuckWebhook(UUID id, String provider, String eventId, String type, Instant receivedAt, int attempts, String error) {}

    /** What one replay did: processed, already done before, or failed again with this error. */
    public record ReplayResult(UUID id, String eventId, String outcome, String error) {}

    public List<StuckWebhook> stuckWebhooks(int limit) {
        return jdbc.sql("""
            SELECT id, provider, event_id, type, received_at, attempts, error FROM webhook_event
            WHERE processed_at IS NULL ORDER BY received_at LIMIT :l""").param("l", limit)
            .query((rs, i) -> new StuckWebhook(rs.getObject("id", UUID.class), rs.getString("provider"), rs.getString("event_id"),
                rs.getString("type"), rs.getTimestamp("received_at").toInstant(), rs.getInt("attempts"), rs.getString("error")))
            .list();
    }

    /**
     * Applies one stored event again (RUNBOOK: replaying webhooks). Safe to repeat: the row lock and
     * {@code processed_at} make an event change state once however often it is replayed or redelivered.
     */
    public ReplayResult replayWebhook(UUID webhookId) {
        Map<String, Object> r = jdbc.sql("SELECT provider, event_id, payload::text AS payload FROM webhook_event WHERE id = :id")
            .param("id", webhookId).query().listOfRows().stream().findFirst()
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "not-found", "No such webhook event"));
        String providerName = (String) r.get("provider");
        String eventId = (String) r.get("event_id");
        try {
            PaymentProvider.ProviderEvent ev = providers.get(providerName).parseEvent((String) r.get("payload"));
            Boolean applied = tx.execute(s -> {
                Timestamp processed = jdbc.sql("SELECT processed_at FROM webhook_event WHERE id = :id FOR UPDATE")
                    .param("id", webhookId).query(Timestamp.class).optional().orElse(null);
                if (processed != null) return false;
                apply(providerName, ev);
                jdbc.sql("UPDATE webhook_event SET processed_at = now(), attempts = attempts + 1, error = NULL WHERE id = :id")
                    .param("id", webhookId).update();
                return true;
            });
            return new ReplayResult(webhookId, eventId, Boolean.TRUE.equals(applied) ? "processed" : "already_processed", null);
        } catch (RuntimeException e) {
            String err = e.getClass().getSimpleName() + ": " + e.getMessage();
            jdbc.sql("UPDATE webhook_event SET attempts = attempts + 1, error = :err WHERE id = :id")
                .param("err", err).param("id", webhookId).update();
            log.warn("Replay of {} failed: {}", eventId, e.getMessage());
            return new ReplayResult(webhookId, eventId, "failed", err);
        }
    }

    /** Replays every stored event that was never processed, oldest first. */
    public List<ReplayResult> replayUnprocessed(int limit) {
        return stuckWebhooks(limit).stream().map(w -> replayWebhook(w.id())).toList();
    }

    boolean apply(String providerName, PaymentProvider.ProviderEvent ev) {
        switch (ev.kind()) {
            case payment_succeeded -> {
                Optional<Payment> found = lockPayment(providerName, ev);
                if (found.isEmpty()) return false;
                Payment p = found.get();
                if (p.status != Payment.Status.requires_action && p.status != Payment.Status.failed) return false;
                if (ev.amount() != null && (ev.amount() < p.amount || (ev.currency() != null && !ev.currency().equalsIgnoreCase(p.currency)))) {
                    p.status = Payment.Status.failed;
                    p.failureReason = "amount_mismatch";
                    log.error("Payment {} amount mismatch from {}", p.id, providerName);
                    return true;
                }
                p.status = Payment.Status.succeeded;
                p.failureReason = null;
                if (ev.chargeId() != null) p.providerChargeId = ev.chargeId();
                if (ev.providerFee() != null) p.providerFee = ev.providerFee();
                if (ev.method() != null) p.method = ev.method();
                events.publishEvent(new Events.PaymentSucceeded(p.id, p.businessId, p.payableType, p.payableId, p.amount, p.currency, p.purpose));
                return true;
            }
            case payment_failed -> {
                Optional<Payment> found = lockPayment(providerName, ev);
                if (found.isEmpty() || found.get().status != Payment.Status.requires_action) return false;
                Payment p = found.get();
                p.status = Payment.Status.failed;
                p.failureReason = ev.failureReason();
                events.publishEvent(new Events.PaymentFailed(p.id, p.businessId, p.payableType, p.payableId, ev.failureReason()));
                return true;
            }
            case refund_succeeded, refund_failed -> {
                Optional<Refund> r = ev.refundId() != null ? refunds.findById(ev.refundId())
                    : Optional.ofNullable(ev.refundRef()).flatMap(refunds::findByProviderRef);
                if (r.isEmpty() || !"pending".equals(r.get().status)) return false;
                Refund refund = r.get();
                Payment p = payments.findById(refund.paymentId).orElseThrow();
                if (ev.kind() == PaymentProvider.EventKind.refund_succeeded) {
                    refund.status = "succeeded";
                    p.status = p.refundedAmount >= p.amount ? Payment.Status.refunded : Payment.Status.partially_refunded;
                    events.publishEvent(new Events.PaymentRefunded(p.id, p.businessId, p.payableType, p.payableId, refund.amount, p.status == Payment.Status.refunded));
                } else {
                    refund.status = "failed";
                    p.refundedAmount -= refund.amount;
                }
                return true;
            }
            case account_updated -> {
                Optional<PaymentAccount> a = accounts.findByProviderAndProviderAccountId(providerName, ev.accountId());
                if (a.isEmpty()) return false;
                PaymentAccount acc = a.get();
                if (ev.chargesEnabled() != null) acc.chargesEnabled = ev.chargesEnabled();
                if (ev.payoutsEnabled() != null) acc.payoutsEnabled = ev.payoutsEnabled();
                if (ev.bankName() != null) acc.bankName = ev.bankName();
                if (ev.bankLast4() != null) acc.bankLast4 = ev.bankLast4();
                acc.status = acc.chargesEnabled && acc.payoutsEnabled ? "active" : acc.chargesEnabled ? "restricted" : "pending";
                events.publishEvent(new Events.PaymentAccountUpdated(acc.businessId, providerName, acc.chargesEnabled, acc.payoutsEnabled));
                return true;
            }
            case payout_updated -> {
                Optional<PaymentAccount> a = accounts.findByProviderAndProviderAccountId(providerName, ev.accountId());
                if (a.isEmpty()) return false;
                Payout po = payouts.findByProviderAndProviderRef(providerName, ev.payoutRef()).orElseGet(Payout::new);
                po.businessId = a.get().businessId;
                po.provider = providerName;
                po.providerRef = ev.payoutRef();
                if (ev.amount() != null) po.amount = ev.amount();
                if (ev.currency() != null) po.currency = ev.currency().toUpperCase();
                po.status = ev.payoutStatus();
                if (ev.payoutArrival() != null) po.arrivalDate = LocalDate.ofInstant(ev.payoutArrival(), ZoneId.of("UTC"));
                payouts.save(po);
                return true;
            }
            case dispute_opened -> {
                Optional<Payment> found = lockPayment(providerName, ev);
                if (found.isEmpty()) return false;
                found.get().status = Payment.Status.disputed;
                return true;
            }
            case subscription_updated -> {
                events.publishEvent(new Events.SubscriptionUpdated(ev.subscriptionId(), ev.subscriptionStatus(), ev.periodEnd(), ev.metadata() == null ? Map.of() : ev.metadata()));
                String kind = ev.metadata() == null ? null : ev.metadata().get("kind");
                if ("plug_pro".equals(kind) && ev.metadata().get("business_id") != null) {
                    boolean active = "active".equals(ev.subscriptionStatus()) || "trialing".equals(ev.subscriptionStatus());
                    UUID businessId = UUID.fromString(ev.metadata().get("business_id"));
                    jdbc.sql("UPDATE business SET plan_subscription_id = :s, plan_renews_at = :r WHERE id = :b")
                        .param("s", ev.subscriptionId())
                        .param("r", ev.periodEnd() == null ? null : Timestamp.from(ev.periodEnd()))
                        .param("b", businessId).update();
                    events.publishEvent(new Events.PlanChanged(businessId, active ? "pro" : "free"));
                }
                return true;
            }
            default -> {
                return false;
            }
        }
    }

    private Optional<Payment> lockPayment(String provider, PaymentProvider.ProviderEvent ev) {
        if (ev.paymentRef() != null) {
            Optional<Payment> p = payments.lockByRef(provider, ev.paymentRef());
            if (p.isPresent()) return p;
        }
        if (ev.chargeId() != null) {
            Optional<Payment> p = payments.lockByChargeId(provider, ev.chargeId());
            if (p.isPresent()) return p;
        }
        if (ev.metadata() != null && ev.metadata().get("payment_id") != null) {
            return payments.findById(UUID.fromString(ev.metadata().get("payment_id")));
        }
        return Optional.empty();
    }

    // ---------------------------------------------------------------- refunds

    /**
     * Refunds up to {@code amount} across the succeeded payments of a booking or order (newest first).
     * @return the amount sent for refund
     */
    @Transactional
    public long refundPayable(String payableType, UUID payableId, long amount, String reason, UUID requestedBy) {
        if (amount <= 0) return 0;
        List<Payment> list = new ArrayList<>(payments.findByPayableTypeAndPayableIdOrderByCreatedAtAsc(payableType, payableId));
        Collections.reverse(list);
        long remaining = amount;
        for (Payment p : list) {
            if (remaining <= 0) break;
            long take = Math.min(remaining, p.refundable());
            if (take <= 0) continue;
            refundOne(p, take, reason, requestedBy);
            remaining -= take;
        }
        return amount - remaining;
    }

    @Transactional
    public RefundView refundPayment(UUID businessId, UUID paymentId, long amount, String reason, UUID requestedBy) {
        Payment p = payments.findById(paymentId).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Payment"));
        if (amount <= 0 || amount > p.refundable()) {
            throw ApiException.badRequest("bad-refund", "You can refund up to " + p.refundable() + " on this payment");
        }
        return refundOne(p, amount, reason, requestedBy);
    }

    private RefundView refundOne(Payment p, long amount, String reason, UUID requestedBy) {
        Refund r = new Refund();
        r.paymentId = p.id;
        r.amount = amount;
        r.currency = p.currency;
        r.reason = reason;
        r.requestedBy = requestedBy;
        refunds.saveAndFlush(r);
        p.refundedAmount += amount;
        if ("cash".equals(p.provider)) {
            r.status = "succeeded";
            p.status = p.refundedAmount >= p.amount ? Payment.Status.refunded : Payment.Status.partially_refunded;
            events.publishEvent(new Events.PaymentRefunded(p.id, p.businessId, p.payableType, p.payableId, amount, p.status == Payment.Status.refunded));
        } else {
            PaymentProvider.ProviderRefund res = providers.get(p.provider).refund(new PaymentProvider.RefundRequest(
                p.providerRef, p.providerChargeId, amount, p.currency, reason, r.id));
            r.providerRef = res.ref();
        }
        return new RefundView(r.id, r.amount, r.currency, r.status, r.reason, r.createdAt);
    }

    /** Marks open payment attempts for a payable as abandoned (hold or order timed out). */
    @Transactional
    public void abandonPending(String payableType, UUID payableId) {
        for (Payment p : payments.findByPayableTypeAndPayableIdOrderByCreatedAtAsc(payableType, payableId)) {
            if (p.status == Payment.Status.requires_action) {
                p.status = Payment.Status.failed;
                p.failureReason = "expired";
            }
        }
    }

    public List<PaymentView> forPayable(String payableType, UUID payableId) {
        return payments.findByPayableTypeAndPayableIdOrderByCreatedAtAsc(payableType, payableId).stream().map(PaymentService::view).toList();
    }

    public long paidFor(String payableType, UUID payableId) {
        return payments.findByPayableTypeAndPayableIdOrderByCreatedAtAsc(payableType, payableId).stream()
            .filter(p -> p.status == Payment.Status.succeeded || p.status == Payment.Status.partially_refunded)
            .mapToLong(p -> p.amount - p.refundedAmount).sum();
    }

    // ---------------------------------------------------------------- accounts (B08, B37)

    PaymentAccount chargeableAccount(UUID businessId, String country) {
        List<String> allowed = PaymentProviders.allowedFor(country);
        return accounts.findByBusinessId(businessId).stream()
            .filter(a -> a.chargesEnabled && allowed.contains(a.provider))
            .findFirst()
            .orElseThrow(() -> ApiException.unprocessable("payments-not-set-up", "This business cannot take payments yet"));
    }

    public boolean canTakePayments(UUID businessId) {
        var b = directory.get(businessId);
        List<String> allowed = PaymentProviders.allowedFor(b.country());
        return accounts.findByBusinessId(businessId).stream().anyMatch(a -> a.chargesEnabled && allowed.contains(a.provider));
    }

    public List<AccountView> accounts(UUID businessId) {
        return accounts.findByBusinessId(businessId).stream().map(PaymentService::view).toList();
    }

    @Transactional
    public Onboarding startOnboarding(UUID businessId, String preferredProvider, String bankCode, String accountNumber,
                                      String returnUrl) {
        var b = directory.get(businessId);
        PaymentProvider provider = providers.forCountry(b.country(), preferredProvider);
        PaymentAccount acc = accounts.findByBusinessIdAndProvider(businessId, provider.name()).orElseGet(PaymentAccount::new);
        if (!"stripe".equals(provider.name()) && (bankCode == null || accountNumber == null)) {
            throw ApiException.badRequest("bank-required", "Choose your bank and enter your account number");
        }
        PaymentProvider.AccountLink link = provider.createAccountLink(new PaymentProvider.AccountLinkRequest(
            businessId, acc.providerAccountId, b.country(), b.name(), b.email(), returnUrl, returnUrl, bankCode, accountNumber,
            "pro".equals(b.plan()) ? feeBpsPro : feeBpsFree));
        acc.businessId = businessId;
        acc.provider = provider.name();
        acc.providerAccountId = link.accountId();
        acc.chargesEnabled = acc.chargesEnabled || link.chargesEnabled();
        acc.payoutsEnabled = acc.payoutsEnabled || link.payoutsEnabled();
        if (link.bankName() != null) acc.bankName = link.bankName();
        if (link.bankLast4() != null) acc.bankLast4 = link.bankLast4();
        if (link.accountName() != null) acc.accountName = link.accountName();
        if (bankCode != null) acc.bankCode = bankCode;
        acc.status = acc.chargesEnabled && acc.payoutsEnabled ? "active" : acc.chargesEnabled ? "restricted" : "pending";
        accounts.save(acc);
        if (link.chargesEnabled() || link.payoutsEnabled()) {
            events.publishEvent(new Events.PaymentAccountUpdated(businessId, provider.name(), acc.chargesEnabled, acc.payoutsEnabled));
        }
        return new Onboarding(view(acc), link.url());
    }

    @Transactional
    public AccountView setPayByBank(UUID businessId, boolean enabled) {
        PaymentAccount acc = accounts.findByBusinessIdAndProvider(businessId, "stripe")
            .orElseThrow(() -> ApiException.unprocessable("stripe-required", "Pay by bank needs a Stripe payout account"));
        acc.payByBankEnabled = enabled;
        return view(acc);
    }

    public List<PaymentProvider.Bank> banks(String country, String provider) {
        return providers.forCountry(country, provider).banks(country);
    }

    // ---------------------------------------------------------------- subscriptions

    /** Starts a recurring payment: a customer membership (to the business) or Kerbstall Pro (to the platform). */
    public PaymentView startSubscription(UUID businessId, UUID customerId, UUID referenceId, String kind, String name,
                                         long amount, String currency, String interval, String returnUrl, boolean platform) {
        var b = directory.get(businessId);
        PaymentProvider provider;
        String accountId = null;
        if (platform) {
            provider = providers.forCountry(b.country(), null);
        } else {
            PaymentAccount acc = chargeableAccount(businessId, b.country());
            provider = providers.get(acc.provider);
            accountId = acc.providerAccountId;
        }
        String email = platform ? (b.email() != null ? b.email() : "owner@kerbstall.com")
            : guestEmail(customerId == null ? null : users.contact(customerId).orElse(null));
        Map<String, String> meta = Map.of("kind", kind, "business_id", businessId.toString(), "reference_id", referenceId.toString());
        PaymentProvider.ProviderPayment res = provider.createSubscription(new PaymentProvider.SubscriptionRequest(
            referenceId, accountId, name, amount, currency, interval, email, null,
            platform ? 0 : ("pro".equals(b.plan()) ? feeBpsPro : feeBpsFree), returnUrl, meta));
        return new PaymentView(referenceId, "requires_action", provider.name(), null, amount, 0, 0, currency, "subscription",
            kind, referenceId, res.clientSecret(), res.checkoutUrl(), Instant.now());
    }

    public void cancelSubscription(UUID businessId, String subscriptionId, boolean platform) {
        var b = directory.get(businessId);
        String providerName = platform ? providers.forCountry(b.country(), null).name()
            : chargeableAccount(businessId, b.country()).provider;
        providers.get(providerName).cancelSubscription(subscriptionId);
    }

    // ---------------------------------------------------------------- money (B20, B21)

    public MoneySummary summary(UUID businessId) {
        var b = directory.get(businessId);
        ZoneId zone = b.zone();
        LocalDate today = LocalDate.now(zone);
        Instant now = Instant.now().plusSeconds(60);
        Instant dayStart = today.atStartOfDay(zone).toInstant();
        Instant weekStart = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).atStartOfDay(zone).toInstant();
        Instant lastWeekStart = weekStart.minus(Duration.ofDays(7));
        long allTime = jdbc.sql("""
            SELECT coalesce(sum(amount - refunded_amount - fee), 0) FROM payment
            WHERE business_id = :b AND provider <> 'cash' AND status IN ('succeeded','partially_refunded')""")
            .param("b", businessId).query(Long.class).single();
        long paidOut = jdbc.sql("SELECT coalesce(sum(amount), 0) FROM payout WHERE business_id = :b AND status IN ('paid','in_transit','pending')")
            .param("b", businessId).query(Long.class).single();
        List<PayoutView> recent = payouts.findTop20ByBusinessIdOrderByCreatedAtDesc(businessId).stream().map(PaymentService::view).toList();
        PayoutView next = recent.stream().filter(p -> p.status().equals("pending") || p.status().equals("in_transit")).findFirst().orElse(null);
        return new MoneySummary(b.currency(), net(businessId, dayStart, now), net(businessId, weekStart, now),
            net(businessId, lastWeekStart, weekStart), Math.max(0, allTime - paidOut), next, recent, accounts(businessId), b.cashEnabled());
    }

    long net(UUID businessId, Instant from, Instant to) {
        return jdbc.sql("""
            SELECT coalesce(sum(amount - refunded_amount - fee), 0) FROM payment
            WHERE business_id = :b AND status IN ('succeeded','partially_refunded','refunded') AND created_at >= :f AND created_at < :t""")
            .param("b", businessId).param("f", Timestamp.from(from)).param("t", Timestamp.from(to))
            .query(Long.class).single();
    }

    /** Daily takings for insights and the assistant. */
    public Map<LocalDate, Long> dailyTakings(UUID businessId, LocalDate from, LocalDate to, ZoneId zone) {
        Map<LocalDate, Long> out = new TreeMap<>();
        jdbc.sql("""
            SELECT (created_at AT TIME ZONE :z)::date AS d, sum(amount - refunded_amount - fee) AS v FROM payment
            WHERE business_id = :b AND status IN ('succeeded','partially_refunded','refunded')
              AND created_at >= :f AND created_at < :t GROUP BY 1""")
            .param("z", zone.getId()).param("b", businessId)
            .param("f", Timestamp.from(from.atStartOfDay(zone).toInstant()))
            .param("t", Timestamp.from(to.plusDays(1).atStartOfDay(zone).toInstant()))
            .query((rs, i) -> Map.entry(rs.getDate("d").toLocalDate(), rs.getLong("v")))
            .list().forEach(e -> out.put(e.getKey(), e.getValue()));
        return out;
    }

    public CursorPage<PaymentView> transactions(UUID businessId, String cursor, int limit) {
        CursorPage.Cursor c = CursorPage.Cursor.decode(cursor);
        Instant before = c == null ? Instant.now().plusSeconds(3600) : c.at();
        UUID id = c == null ? new UUID(-1L, -1L) : c.id();
        List<PaymentView> rows = payments.page(businessId, before, id, limit + 1).stream().map(PaymentService::view).toList();
        return CursorPage.of(rows, limit, p -> new CursorPage.Cursor(p.createdAt(), p.id()));
    }

    public TransactionDetail transaction(UUID businessId, UUID paymentId) {
        Payment p = payments.findById(paymentId).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Payment"));
        return new TransactionDetail(view(p), refunds.findByPaymentIdOrderByCreatedAtAsc(p.id).stream()
            .map(r -> new RefundView(r.id, r.amount, r.currency, r.status, r.reason, r.createdAt)).toList());
    }

    public List<PaymentView> forCustomer(UUID customerId) {
        return payments.findByCustomerIdOrderByCreatedAtDesc(customerId).stream().map(PaymentService::view).toList();
    }

    // ---------------------------------------------------------------- views

    static PaymentView view(Payment p) {
        boolean open = p.status == Payment.Status.requires_action;
        return new PaymentView(p.id, p.status.name(), p.provider, p.method, p.amount, p.refundedAmount, p.fee, p.currency,
            p.purpose, p.payableType, p.payableId, open ? p.clientSecret : null, open ? p.checkoutUrl : null, p.createdAt);
    }

    static AccountView view(PaymentAccount a) {
        return new AccountView(a.provider, a.status, a.chargesEnabled, a.payoutsEnabled, a.payByBankEnabled, a.bankName,
            a.bankLast4, a.accountName, a.payoutSchedule);
    }

    static PayoutView view(Payout p) {
        return new PayoutView(p.id, p.amount, p.currency, p.status, p.arrivalDate, p.createdAt);
    }
}
