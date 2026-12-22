package com.plug.ordering.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface FoodDropRepository extends JpaRepository<FoodDrop, UUID> {
    List<FoodDrop> findByBusinessIdOrderByDropDateDesc(UUID businessId);

    @Query("select d from FoodDrop d where d.businessId = :businessId and d.status = com.plug.ordering.domain.FoodDrop.Status.live and d.collectionEnd > :now order by d.orderCutoff")
    List<FoodDrop> liveFor(UUID businessId, Instant now);

    @Query("select d from FoodDrop d where d.status = com.plug.ordering.domain.FoodDrop.Status.live and d.collectionEnd < :now")
    List<FoodDrop> finishedBefore(Instant now);
}
