package com.plug.payments.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PayoutRepository extends JpaRepository<Payout, UUID> {
    Optional<Payout> findByProviderAndProviderRef(String provider, String providerRef);
    List<Payout> findTop20ByBusinessIdOrderByCreatedAtDesc(UUID businessId);
}
