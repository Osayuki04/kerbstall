package com.plug.payments.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "payout")
public class Payout {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String provider;
    @Column(name = "provider_ref") public String providerRef;
    public long amount;
    public String currency;
    public String status;
    @Column(name = "arrival_date") public LocalDate arrivalDate;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
}
