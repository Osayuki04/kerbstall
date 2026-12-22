package com.plug.ordering.domain;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface OrderRepository extends JpaRepository<Order, UUID> {
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from Order o where o.id = :id")
    Optional<Order> lock(UUID id);

    List<Order> findByCustomerIdOrderByCreatedAtDesc(UUID customerId);

    List<Order> findByBusinessIdAndCustomerIdOrderByCreatedAtDesc(UUID businessId, UUID customerId);
    List<Order> findByBusinessIdAndGuestPhoneOrderByCreatedAtDesc(UUID businessId, String guestPhone);

    @Query("select o from Order o where o.businessId = :businessId and o.status in :statuses and (:dropId is null or o.dropId = :dropId) order by o.createdAt")
    List<Order> board(UUID businessId, Collection<Order.Status> statuses, UUID dropId);

    @Query("select o from Order o where o.businessId = :businessId and o.createdAt >= :from and o.createdAt < :to order by o.createdAt desc")
    List<Order> createdBetween(UUID businessId, Instant from, Instant to);

    @Query("select count(o) from Order o where o.businessId = :businessId and o.customerId = :customerId and o.status in :statuses")
    long countForCustomer(UUID businessId, UUID customerId, Collection<Order.Status> statuses);

    List<Order> findByDropId(UUID dropId);

    @Query("select o from Order o where o.status = com.plug.ordering.domain.Order.Status.ready and o.readyAt < :before")
    List<Order> readyBefore(Instant before);
}
