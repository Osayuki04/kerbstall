package com.plug.catalog.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AddonRepository extends JpaRepository<Addon, UUID> {
    List<Addon> findByBusinessIdOrderByNameAsc(UUID businessId);
}
