package com.plug.payments.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "payment")
public class Payment {
    public enum Status { requires_action, succeeded, failed, refunded, partially_refunded, disputed }

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    @Column(name = "customer_id") public UUID customerId;
    @Column(name = "payable_type") public String payableType;
    @Column(name = "payable_id") public UUID payableId;
    public String purpose = "full";
    public String provider;
    public String method;
    @Column(name = "provider_ref") public String providerRef;
    @Column(name = "provider_charge_id") public String providerChargeId;
    @Column(name = "client_secret") public String clientSecret;
    @Column(name = "checkout_url") public String checkoutUrl;
    public long amount;
    public long fee;
    @Column(name = "provider_fee") public Long providerFee;
    @Column(name = "refunded_amount") public long refundedAmount;
    public String currency;
    @Column(name = "customer_email") public String customerEmail;
    @Enumerated(EnumType.STRING) public Status status = Status.requires_action;
    @Column(name = "failure_reason") public String failureReason;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();

    public long refundable() { return status == Status.succeeded || status == Status.partially_refunded ? amount - refundedAmount : 0; }
}
