package com.plug.catalog.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductVariantRepository extends JpaRepository<ProductVariant, UUID> {
    List<ProductVariant> findByProductIdOrderBySortOrderAsc(UUID productId); List<ProductVariant> findByProductIdIn(java.util.Collection<UUID> productIds);
}
