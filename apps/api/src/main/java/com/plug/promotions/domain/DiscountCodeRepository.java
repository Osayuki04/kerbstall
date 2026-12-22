package com.plug.promotions.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DiscountCodeRepository extends JpaRepository<DiscountCode, UUID> {
    Optional<DiscountCode> findByBusinessIdAndCode(UUID businessId, String code);
    List<DiscountCode> findByBusinessIdOrderByCreatedAtDesc(UUID businessId);
    List<DiscountCode> findByCodeAndActiveTrue(String code);
    List<DiscountCode> findByBusinessIdInAndActiveTrueOrderByCreatedAtDesc(List<UUID> businessIds);
}
