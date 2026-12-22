package com.plug.promotions.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MembershipRepository extends JpaRepository<Membership, UUID> {
    List<Membership> findByCustomerIdOrderByCreatedAtDesc(UUID customerId);
    Optional<Membership> findByProviderSubscriptionId(String id);
    List<Membership> findByPlanIdIn(java.util.Collection<UUID> planIds);
}
