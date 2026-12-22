package com.plug.payments.app;

import java.util.List;
import java.util.UUID;

/** Saved cards for UK customers (C22), held by Stripe on the platform account. */
public interface CardVault {
    record Card(String id, String brand, String last4, int expMonth, int expYear, boolean isDefault) {}

    record SetupSession(String customerId, String setupIntentClientSecret, String ephemeralKey) {}

    List<Card> list(UUID userId);

    /** Starts adding a card with Stripe's PaymentSheet in setup mode. */
    SetupSession setup(UUID userId);

    void remove(UUID userId, String cardId);
}
