package com.plug.inventory.domain;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RecipeLineRepository extends JpaRepository<RecipeLine, UUID> {
    List<RecipeLine> findByProductId(UUID productId);

    List<RecipeLine> findByProductIdIn(Collection<UUID> productIds);

    void deleteByProductId(UUID productId);
}
