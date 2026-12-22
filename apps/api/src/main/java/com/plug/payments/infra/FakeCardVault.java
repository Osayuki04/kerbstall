package com.plug.payments.infra;

import com.plug.payments.app.CardVault;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** In-memory saved cards for local development. Setting up a card adds a Visa ending 4242. */
@Component
@Profile("fake-payments")
class FakeCardVault implements CardVault {
    private final Map<UUID, List<Card>> cards = new ConcurrentHashMap<>();

    @Override
    public List<Card> list(UUID userId) { return List.copyOf(cards.getOrDefault(userId, List.of())); }

    @Override
    public SetupSession setup(UUID userId) {
        cards.computeIfAbsent(userId, k -> new ArrayList<>())
            .add(new Card("pm_fake_" + UUID.randomUUID().toString().substring(0, 8), "visa", "4242", 12, 2030, cards.get(userId).isEmpty()));
        return new SetupSession("cus_fake_" + userId.toString().substring(0, 8), "fake_seti_secret", "fake_ephemeral_key");
    }

    @Override
    public void remove(UUID userId, String cardId) {
        cards.getOrDefault(userId, new ArrayList<>()).removeIf(c -> c.id().equals(cardId));
    }
}
