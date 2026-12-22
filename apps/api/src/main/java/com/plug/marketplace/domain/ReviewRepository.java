package com.plug.marketplace.domain;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ReviewRepository extends JpaRepository<Review, UUID> {
    @Query("""
        select r from Review r where r.businessId = :businessId and r.hidden = false
          and (r.createdAt < :before or (r.createdAt = :before and r.id < :afterId))
        order by r.createdAt desc, r.id desc""")
    List<Review> page(UUID businessId, Instant before, UUID afterId, Limit limit);

    List<Review> findByCustomerIdOrderByCreatedAtDesc(UUID customerId);

    Optional<Review> findByAppointmentId(UUID appointmentId);

    Optional<Review> findByOrderId(UUID orderId);
}
