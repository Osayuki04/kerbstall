package com.plug.payments.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "refund")
public class Refund {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "payment_id") public UUID paymentId;
    public long amount;
    public String currency;
    public String reason;
    @Column(name = "provider_ref") public String providerRef;
    public String status = "pending";
    @Column(name = "requested_by") public UUID requestedBy;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();
}
