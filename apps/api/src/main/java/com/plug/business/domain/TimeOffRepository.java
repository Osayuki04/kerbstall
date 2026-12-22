package com.plug.business.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface TimeOffRepository extends JpaRepository<TimeOff, UUID> {
    @Query("select t from TimeOff t where t.staffId = :staffId and t.endAt > :from and t.startAt < :to order by t.startAt")
    List<TimeOff> overlapping(UUID staffId, Instant from, Instant to);
}
