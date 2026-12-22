package com.plug.inventory.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SupplyRepository extends JpaRepository<Supply, UUID> {
    List<Supply> findByBusinessIdOrderByNameAsc(UUID businessId);
}
