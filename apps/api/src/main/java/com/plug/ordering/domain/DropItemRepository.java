package com.plug.ordering.domain;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DropItemRepository extends JpaRepository<DropItem, UUID> {
    List<DropItem> findByDropId(UUID dropId);

    List<DropItem> findByDropIdIn(Collection<UUID> dropIds);

    Optional<DropItem> findByDropIdAndProductId(UUID dropId, UUID productId);
}
