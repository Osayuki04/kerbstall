package com.plug.marketplace.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReportRepository extends JpaRepository<Report, UUID> {
    List<Report> findByStatusOrderByCreatedAtAsc(String status);

    long countByTargetTypeAndTargetIdAndStatus(String targetType, UUID targetId, String status);
}
