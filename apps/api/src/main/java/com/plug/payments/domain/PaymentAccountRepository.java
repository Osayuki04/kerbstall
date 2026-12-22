package com.plug.payments.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentAccountRepository extends JpaRepository<PaymentAccount, UUID> {
    List<PaymentAccount> findByBusinessId(UUID businessId);
    Optional<PaymentAccount> findByBusinessIdAndProvider(UUID businessId, String provider);
    Optional<PaymentAccount> findByProviderAndProviderAccountId(String provider, String providerAccountId);
}
