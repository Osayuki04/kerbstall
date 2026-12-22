package com.plug.payments.infra;

import com.plug.identity.app.UserService;
import com.plug.payments.app.CardVault;
import com.plug.shared.error.ApiException;
import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.Customer;
import com.stripe.model.EphemeralKey;
import com.stripe.model.PaymentMethod;
import com.stripe.model.SetupIntent;
import com.stripe.net.RequestOptions;
import com.stripe.param.CustomerCreateParams;
import com.stripe.param.CustomerPaymentMethodListParams;
import com.stripe.param.EphemeralKeyCreateParams;
import com.stripe.param.SetupIntentCreateParams;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("!fake-payments")
class StripeCardVault implements CardVault {
    private static final String API_VERSION = "2025-06-30.basil";
    private final StripeClient stripe;
    private final UserService users;

    StripeCardVault(@Value("${plug.payments.stripe.secret-key}") String key,
                    @Value("${plug.payments.stripe.api-base}") String apiBase, UserService users) {
        this.stripe = StripeClient.builder().setApiKey(key).setApiBase(apiBase).build();
        this.users = users;
    }

    private String customerId(UUID userId) throws StripeException {
        var existing = users.stripeCustomerId(userId);
        if (existing.isPresent() && existing.get() != null) return existing.get();
        var contact = users.contact(userId).orElseThrow(() -> ApiException.notFound("User"));
        Customer c = stripe.customers().create(CustomerCreateParams.builder()
            .setEmail(contact.email()).setPhone(contact.phone()).setName(contact.name())
            .putMetadata("user_id", userId.toString()).build(),
            RequestOptions.builder().setIdempotencyKey("cus-" + userId).build());
        users.setStripeCustomerId(userId, c.getId());
        return c.getId();
    }

    @Override
    public List<Card> list(UUID userId) {
        try {
            var id = users.stripeCustomerId(userId).orElse(null);
            if (id == null) return List.of();
            return stripe.customers().paymentMethods().list(id, CustomerPaymentMethodListParams.builder()
                    .setType(CustomerPaymentMethodListParams.Type.CARD).build())
                .getData().stream()
                .map(pm -> new Card(pm.getId(), pm.getCard().getBrand(), pm.getCard().getLast4(),
                    pm.getCard().getExpMonth().intValue(), pm.getCard().getExpYear().intValue(), false))
                .toList();
        } catch (StripeException e) {
            throw new IllegalStateException("Stripe list cards failed: " + e.getCode(), e);
        }
    }

    @Override
    public SetupSession setup(UUID userId) {
        try {
            String customer = customerId(userId);
            SetupIntent si = stripe.setupIntents().create(SetupIntentCreateParams.builder()
                .setCustomer(customer)
                .setAutomaticPaymentMethods(SetupIntentCreateParams.AutomaticPaymentMethods.builder().setEnabled(true).build())
                .build());
            EphemeralKey key = stripe.ephemeralKeys().create(EphemeralKeyCreateParams.builder()
                .setCustomer(customer).setStripeVersion(API_VERSION).build());
            return new SetupSession(customer, si.getClientSecret(), key.getSecret());
        } catch (StripeException e) {
            throw new IllegalStateException("Stripe setup failed: " + e.getCode(), e);
        }
    }

    @Override
    public void remove(UUID userId, String cardId) {
        try {
            String customer = users.stripeCustomerId(userId).orElseThrow(() -> ApiException.notFound("Card"));
            PaymentMethod pm = stripe.paymentMethods().retrieve(cardId);
            if (!customer.equals(pm.getCustomer())) throw ApiException.notFound("Card");
            stripe.paymentMethods().detach(cardId);
        } catch (StripeException e) {
            throw new IllegalStateException("Stripe detach failed: " + e.getCode(), e);
        }
    }
}
