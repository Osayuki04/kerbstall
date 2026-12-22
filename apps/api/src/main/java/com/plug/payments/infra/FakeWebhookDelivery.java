package com.plug.payments.infra;

import com.plug.payments.app.PaymentService;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** Delivers webhooks the fake providers raise, after the caller's transaction commits, like a real provider would. */
@Component
@Profile("fake-payments")
class FakeWebhookDelivery {
    private static final Logger log = LoggerFactory.getLogger(FakeWebhookDelivery.class);
    private final PaymentService payments;

    FakeWebhookDelivery(@Lazy PaymentService payments) { this.payments = payments; }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    void deliver(FakePaymentProviders.FakeWebhook w) {
        Thread.ofVirtual().start(() -> {
            try {
                payments.handleWebhook(w.provider(), w.body(), Map.of(FakePaymentProviders.SIGNATURE_HEADER, FakePaymentProviders.sign(w.body())));
            } catch (RuntimeException e) {
                log.warn("Fake webhook delivery failed: {}", e.getMessage());
            }
        });
    }
}
