package com.plug.business.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LocationRepository extends JpaRepository<Location, UUID> {
    List<Location> findByBusinessIdOrderByMainDescNameAsc(UUID businessId);
    Optional<Location> findByBusinessIdAndMainTrue(UUID businessId);
    long countByBusinessId(UUID businessId);
}
