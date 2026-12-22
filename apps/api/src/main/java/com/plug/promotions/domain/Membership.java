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
@Table(name = "membership")
public class Membership {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "customer_id") public UUID customerId;
    @Column(name = "plan_id") public UUID planId;
    public String status = "pending";
    @Column(name = "provider_subscription_id") public String providerSubscriptionId;
    @Column(name = "sessions_used") public int sessionsUsed;
    @Column(name = "current_period_end") public Instant currentPeriodEnd;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();
}
