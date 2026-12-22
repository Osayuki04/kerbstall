package com.plug.promotions.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** A bundle of prepaid sessions of one service (table "package"). */
@Entity
@Table(name = "package")
public class ServicePackage {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String name;
    public String description;
    @Column(name = "service_id") public UUID serviceId;
    public int sessions;
    public long price;
    public String currency;
    @Column(name = "valid_days") public int validDays = 180;
    public boolean active = true;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
}
