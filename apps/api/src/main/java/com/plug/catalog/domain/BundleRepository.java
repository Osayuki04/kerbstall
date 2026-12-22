package com.plug.catalog.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BundleRepository extends JpaRepository<Bundle, UUID> {
    List<Bundle> findByBusinessIdOrderByCreatedAtDesc(UUID businessId);
}
