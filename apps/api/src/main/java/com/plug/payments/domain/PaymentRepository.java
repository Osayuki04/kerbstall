package com.plug.payments.domain;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface PaymentRepository extends JpaRepository<Payment, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Payment p where p.provider = :provider and p.providerRef = :ref")
    Optional<Payment> lockByRef(String provider, String ref);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Payment p where p.provider = :provider and p.providerChargeId = :chargeId")
    Optional<Payment> lockByChargeId(String provider, String chargeId);

    List<Payment> findByPayableTypeAndPayableIdOrderByCreatedAtAsc(String payableType, UUID payableId);

    @Query("select p from Payment p where p.businessId = :businessId and p.status <> com.plug.payments.domain.Payment.Status.requires_action and (p.createdAt < :before or (p.createdAt = :before and p.id < :id)) order by p.createdAt desc, p.id desc limit :limit")
    List<Payment> page(UUID businessId, Instant before, UUID id, int limit);

    List<Payment> findByCustomerIdOrderByCreatedAtDesc(UUID customerId);
}
