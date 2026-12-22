package com.plug.ordering.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.Generated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "orders")
public class Order {
    public enum Status { pending_payment, paid, preparing, ready, out_for_delivery, completed, cancelled, refunded }
    public enum Type { collection, delivery }
    public enum Source { marketplace, booking_page, story_link, manual }

    /** Orders that still hold stock and a slot place. */
    public static final Set<Status> ACTIVE = EnumSet.of(Status.pending_payment, Status.paid, Status.preparing, Status.ready, Status.out_for_delivery);

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Generated @Column(insertable = false, updatable = false) public Long number;
    @Column(name = "business_id") public UUID businessId;
    @Column(name = "customer_id") public UUID customerId;
    @Column(name = "guest_name") public String guestName;
    @Column(name = "guest_phone") public String guestPhone;
    @Column(name = "drop_id") public UUID dropId;
    @Column(name = "slot_id") public UUID slotId;
    @Column(name = "location_id") public UUID locationId;
    @Enumerated(EnumType.STRING) public Type type;
    @JdbcTypeCode(SqlTypes.JSON) public Map<String, Object> address;
    @Enumerated(EnumType.STRING) public Status status;
    public long subtotal;
    public long discount;
    @Column(name = "delivery_fee") public long deliveryFee;
    public long total;
    public String currency;
    @Column(name = "discount_code_id") public UUID discountCodeId;
    @Enumerated(EnumType.STRING) public Source source = Source.marketplace;
    @Column(name = "story_link_id") public UUID storyLinkId;
    public String notes;
    @Column(name = "pay_in_person") public boolean payInPerson;
    @Column(name = "expires_at") public Instant expiresAt;
    @Column(name = "paid_at") public Instant paidAt;
    @Column(name = "ready_at") public Instant readyAt;
    @Column(name = "completed_at") public Instant completedAt;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();
}
