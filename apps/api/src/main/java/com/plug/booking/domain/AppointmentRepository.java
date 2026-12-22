package com.plug.booking.domain;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface AppointmentRepository extends JpaRepository<Appointment, UUID> {

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Appointment a where a.id = :id")
    java.util.Optional<Appointment> lock(UUID id);

    @Query("select count(a) > 0 from Appointment a where a.staffId = :staffId and a.id <> :exclude and a.status in :statuses and a.endAt > :start and a.startAt < :end")
    boolean overlapping(UUID staffId, UUID exclude, Collection<Appointment.Status> statuses, Instant start, Instant end);

    @Query("select count(a) from Appointment a where a.businessId = :businessId and a.customerId = :customerId and a.status in :statuses")
    long countForCustomer(UUID businessId, UUID customerId, Collection<Appointment.Status> statuses);

    @Query("select a from Appointment a where a.staffId in :staffIds and a.status in :statuses and a.endAt > :from and a.startAt < :to")
    List<Appointment> busy(Collection<UUID> staffIds, Collection<Appointment.Status> statuses, Instant from, Instant to);

    @Query("select a from Appointment a where a.businessId = :businessId and a.endAt > :from and a.startAt < :to order by a.startAt")
    List<Appointment> forBusiness(UUID businessId, Instant from, Instant to);

    List<Appointment> findByCustomerIdOrderByStartAtDesc(UUID customerId);

    List<Appointment> findByBusinessIdAndCustomerIdOrderByStartAtDesc(UUID businessId, UUID customerId);
    List<Appointment> findByBusinessIdAndGuestPhoneOrderByStartAtDesc(UUID businessId, String guestPhone);

    @Query("select a from Appointment a where a.status = com.plug.booking.domain.Appointment.Status.confirmed and a.startAt >= :from and a.startAt < :to")
    List<Appointment> confirmedStartingBetween(Instant from, Instant to);

    @Query("select a from Appointment a where a.status = com.plug.booking.domain.Appointment.Status.confirmed and a.endAt < :before")
    List<Appointment> confirmedEndedBefore(Instant before);
}
