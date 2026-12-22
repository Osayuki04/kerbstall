package com.plug.booking.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "appointment")
public class Appointment {
    public enum Status { held, pending_payment, confirmed, completed, no_show, cancelled }
    public enum Source { marketplace, booking_page, story_link, manual }

    /** Statuses that hold the slot (the exclusion constraint applies to these). */
    public static final Set<Status> HOLDING = EnumSet.of(Status.held, Status.pending_payment, Status.confirmed);

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    @Column(name = "location_id") public UUID locationId;
    @Column(name = "staff_id") public UUID staffId;
    @Column(name = "customer_id") public UUID customerId;
    @Column(name = "guest_name") public String guestName;
    @Column(name = "guest_phone") public String guestPhone;
    @Column(name = "service_id") public UUID serviceId;
    @JdbcTypeCode(SqlTypes.JSON) public List<Map<String, Object>> addons = new ArrayList<>();
    @Column(name = "start_at") public Instant startAt;
    /** Includes the service buffer. */
    @Column(name = "end_at") public Instant endAt;
    @Enumerated(EnumType.STRING) public Status status;
    public long price;
    public long deposit;
    public long discount;
    @Column(name = "amount_paid") public long amountPaid;
    public String currency;
    @Column(name = "discount_code_id") public UUID discountCodeId;
    @Column(name = "package_purchase_id") public UUID packagePurchaseId;
    @Column(name = "pay_in_person") public boolean payInPerson;
    public String notes;
    @Enumerated(EnumType.STRING) public Source source;
    @Column(name = "story_link_id") public UUID storyLinkId;
    @Column(name = "hold_expires_at") public Instant holdExpiresAt;
    @Column(name = "cancelled_by") public String cancelledBy;
    @Column(name = "cancel_reason") public String cancelReason;
    @Column(name = "rescheduled_from") public UUID rescheduledFrom;
    @Column(name = "confirmed_at") public Instant confirmedAt;
    /** Set when the business accepts the booking; straight away unless the business reviews bookings first (B13). */
    @Column(name = "accepted_at") public Instant acceptedAt;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();

    public long total() { return price - discount; }
    public long balanceDue() { return Math.max(0, total() - amountPaid); }
}
