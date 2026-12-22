package com.plug.messaging.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AutomationRepository extends JpaRepository<Automation, UUID> {
    List<Automation> findByBusinessId(UUID businessId);

    Optional<Automation> findByBusinessIdAndKind(UUID businessId, String kind);
}
