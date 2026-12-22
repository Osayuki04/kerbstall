package com.plug.promotions.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PackagePurchaseRepository extends JpaRepository<PackagePurchase, UUID> {
    List<PackagePurchase> findByCustomerIdOrderByCreatedAtDesc(UUID customerId);
}
