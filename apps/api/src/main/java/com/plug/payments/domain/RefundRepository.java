package com.plug.payments.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RefundRepository extends JpaRepository<Refund, UUID> {
    Optional<Refund> findByProviderRef(String providerRef);
    List<Refund> findByPaymentIdOrderByCreatedAtAsc(UUID paymentId);
}
