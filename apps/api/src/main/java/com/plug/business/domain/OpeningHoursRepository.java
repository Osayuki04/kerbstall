package com.plug.business.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OpeningHoursRepository extends JpaRepository<OpeningHours, UUID> {
    List<OpeningHours> findByLocationIdOrderByWeekdayAscStartTimeAsc(UUID locationId);
    List<OpeningHours> findByStaffIdOrderByWeekdayAscStartTimeAsc(UUID staffId);
    void deleteByLocationId(UUID locationId);
    void deleteByStaffId(UUID staffId);
}
