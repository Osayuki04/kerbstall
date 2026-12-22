package com.plug.identity.domain;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VerificationRepository extends JpaRepository<Verification, UUID> {
    List<Verification> findByBusinessIdOrderBySubmittedAtDesc(UUID businessId);
    List<Verification> findByUserIdAndBusinessIdIsNullOrderBySubmittedAtDesc(UUID userId);
    Optional<Verification> findByProviderAndProviderRef(String provider, String providerRef);
    List<Verification> findByStatusInOrderBySubmittedAtAsc(Collection<Verification.Status> statuses, Pageable page);
    List<Verification> findByUserId(UUID userId);
}
