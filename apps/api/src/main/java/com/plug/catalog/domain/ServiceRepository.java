package com.plug.catalog.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ServiceRepository extends JpaRepository<ServiceOffering, UUID> {
    List<ServiceOffering> findByBusinessIdOrderBySortOrderAscNameAsc(UUID businessId);
}
