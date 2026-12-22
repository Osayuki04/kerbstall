package com.plug.ordering.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FulfilmentSlotRepository extends JpaRepository<FulfilmentSlot, UUID> {
    List<FulfilmentSlot> findByDropIdOrderByStartAt(UUID dropId);

    List<FulfilmentSlot> findByBusinessIdAndDropIdIsNullOrderByStartAt(UUID businessId);
}
