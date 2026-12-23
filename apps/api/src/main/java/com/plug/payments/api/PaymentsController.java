package com.plug.payments.api;

import com.plug.business.app.BusinessDirectory;
import com.plug.payments.app.CardVault;
import com.plug.payments.app.PaymentProvider;
import com.plug.payments.app.PaymentService;
import com.plug.shared.error.ApiException;
import com.plug.shared.security.CurrentUser;
import com.plug.shared.web.CursorPage;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Payments", description = "Money, payouts, refunds, payout accounts, plan and saved cards (B08, B20, B21, B23, B37, C22)")
public class PaymentsController {
    private final PaymentService payments;
    private final CardVault cards;
    private final BusinessDirectory directory;
    private final PlanPrices planPrices;
    private final String webUrl;

    public PaymentsController(PaymentService payments, CardVault cards, BusinessDirectory directory, PlanPrices planPrices,
                              @Value("${plug.public-web-url}") String webUrl) {
        this.payments = payments;
        this.cards = cards;
        this.directory = directory;
        this.planPrices = planPrices;
        this.webUrl = webUrl;
    }

    @ConfigurationProperties("plug.plans")
    public record PlanPrices(Map<String, Long> proPrice) {}

    // ---- business money ----

    @GetMapping("/v1/business/{businessId}/money")
    @PreAuthorize("@access.can(#businessId, 'payouts')")
    @Operation(summary = "Balance, takings, payouts and payout accounts (B20)")
    public PaymentService.MoneySummary money(@PathVariable UUID businessId) { return payments.summary(businessId); }

    @GetMapping("/v1/business/{businessId}/transactions")
    @PreAuthorize("@access.can(#businessId, 'payouts')")
    public CursorPage<PaymentService.PaymentView> transactions(@PathVariable UUID businessId, @RequestParam(required = false) String cursor,
                                                               @RequestParam(required = false) Integer limit) {
        return payments.transactions(businessId, cursor, CursorPage.clampLimit(limit));
    }

    @GetMapping("/v1/business/{businessId}/transactions/{paymentId}")
    @PreAuthorize("@access.can(#businessId, 'payouts')")
    @Operation(summary = "One transaction with its refunds (B21)")
    public PaymentService.TransactionDetail transaction(@PathVariable UUID businessId, @PathVariable UUID paymentId) {
        return payments.transaction(businessId, paymentId);
    }

    public record RefundRequest(@Positive long amount, @Size(max = 200) String reason) {}

    @PostMapping("/v1/business/{businessId}/payments/{paymentId}/refund")
    @PreAuthorize("@access.can(#businessId, 'payouts')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Refund part or all of a payment (B21). Send an Idempotency-Key.")
    public PaymentService.RefundView refund(@PathVariable UUID businessId, @PathVariable UUID paymentId, @Valid @RequestBody RefundRequest r) {
        return payments.refundPayment(businessId, paymentId, r.amount(), r.reason(), CurrentUser.id());
    }

    // ---- payout accounts (B08, B37) ----

    @GetMapping("/v1/business/{businessId}/payments/accounts")
    @PreAuthorize("@access.can(#businessId, 'payouts')")
    public Map<String, Object> accounts(@PathVariable UUID businessId) {
        var b = directory.get(businessId);
        return Map.of("accounts", payments.accounts(businessId), "allowedProviders",
            com.plug.payments.app.PaymentProviders.allowedFor(b.country()), "country", b.country(), "cashEnabled", b.cashEnabled());
    }

    public record AccountRequest(@Pattern(regexp = "stripe|paystack|flutterwave") String provider, String bankCode,
                                 @Pattern(regexp = "[0-9]{6,20}") String accountNumber, String returnUrl) {}

    @PostMapping("/v1/business/{businessId}/payments/accounts")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @Operation(summary = "Set up the payout account; Stripe returns an onboarding link")
    public PaymentService.Onboarding startOnboarding(@PathVariable UUID businessId, @Valid @RequestBody AccountRequest r) {
        String ret = r.returnUrl() != null ? r.returnUrl() : webUrl + "/dashboard/payments?onboarding=done";
        return payments.startOnboarding(businessId, r.provider(), r.bankCode(), r.accountNumber(), ret);
    }

    @GetMapping("/v1/business/{businessId}/payments/banks")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    public List<PaymentProvider.Bank> banks(@PathVariable UUID businessId, @RequestParam(required = false) String provider) {
        return payments.banks(directory.get(businessId).country(), provider);
    }

    public record Toggle(boolean enabled) {}

    @PutMapping("/v1/business/{businessId}/payments/pay-by-bank")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    public PaymentService.AccountView payByBank(@PathVariable UUID businessId, @RequestBody Toggle t) {
        return payments.setPayByBank(businessId, t.enabled());
    }

    // ---- Kerbstall Pro (B23) ----

    public record PlanRequest(String returnUrl) {}

    @PostMapping("/v1/business/{businessId}/plan/checkout")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @Operation(summary = "Start Kerbstall Pro; returns a hosted checkout URL")
    public PaymentService.PaymentView upgrade(@PathVariable UUID businessId, @RequestBody(required = false) PlanRequest r) {
        var b = directory.get(businessId);
        if (b.isPro()) throw ApiException.conflict("already-pro", "You are already on Kerbstall Pro");
        Long price = planPrices.proPrice().get(b.currency());
        String ret = r != null && r.returnUrl() != null ? r.returnUrl() : webUrl + "/dashboard/plan";
        return payments.startSubscription(businessId, null, businessId, "plug_pro", "Kerbstall Pro", price, b.currency(), "month", ret, true);
    }

    @GetMapping("/v1/plans")
    @Operation(summary = "Kerbstall Pro price per currency")
    public Map<String, Object> plans() {
        return Map.of("pro", planPrices.proPrice(), "feeBps", payments.platformFeeBps(), "features", List.of("Custom domain", "Remove Powered by Kerbstall", "Team members",
            "More locations", "Memberships", "Weekly assistant summary", "200 assistant requests a day"));
    }

    // ---- customer ----

    @GetMapping("/v1/me/payments")
    public List<PaymentService.PaymentView> myPayments() { return payments.forCustomer(CurrentUser.id()); }

    @GetMapping("/v1/me/payment-methods")
    @Operation(summary = "Saved cards (C22)")
    public List<CardVault.Card> cards() { return cards.list(CurrentUser.id()); }

    @PostMapping("/v1/me/payment-methods/setup")
    @Operation(summary = "Start adding a card with Stripe PaymentSheet in setup mode")
    public CardVault.SetupSession addCard() { return cards.setup(CurrentUser.id()); }

    @DeleteMapping("/v1/me/payment-methods/{cardId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeCard(@PathVariable @NotBlank String cardId) { cards.remove(CurrentUser.id(), cardId); }
}
