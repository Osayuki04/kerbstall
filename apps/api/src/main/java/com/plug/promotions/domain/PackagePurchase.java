package com.plug.promotions.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "package_purchase")
public class PackagePurchase {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "package_id") public UUID packageId;
    @Column(name = "customer_id") public UUID customerId;
    @Column(name = "sessions_left") public int sessionsLeft;
    public String status = "pending_payment";
    @Column(name = "expires_at") public Instant expiresAt;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
}
