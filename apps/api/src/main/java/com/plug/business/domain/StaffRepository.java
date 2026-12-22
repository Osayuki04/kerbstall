package com.plug.business.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StaffRepository extends JpaRepository<Staff, UUID> {
    List<Staff> findByBusinessIdAndActiveTrueOrderByCreatedAtAsc(UUID businessId);
    List<Staff> findByBusinessIdOrderByCreatedAtAsc(UUID businessId);
    Optional<Staff> findByBusinessIdAndUserId(UUID businessId, UUID userId);
    List<Staff> findByUserIdAndActiveTrue(UUID userId);
    long countByBusinessIdAndActiveTrue(UUID businessId);
}
