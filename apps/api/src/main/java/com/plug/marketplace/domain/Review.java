package com.plug.marketplace.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** A review of one completed appointment or one completed order. */
@Entity
@Table(name = "review")
public class Review {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    @Column(name = "customer_id") public UUID customerId;
    @Column(name = "appointment_id") public UUID appointmentId;
    @Column(name = "order_id") public UUID orderId;
    public short rating;
    public String body;
    @JdbcTypeCode(SqlTypes.ARRAY) public List<String> photos = new ArrayList<>();
    public String reply;
    @Column(name = "replied_at") public Instant repliedAt;
    public boolean hidden;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
}
