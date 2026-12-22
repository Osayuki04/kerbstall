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
@Table(name = "payment_account")
public class PaymentAccount {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String provider;
    @Column(name = "provider_account_id") public String providerAccountId;
    public String status = "pending";
    @Column(name = "payouts_enabled") public boolean payoutsEnabled;
    @Column(name = "charges_enabled") public boolean chargesEnabled;
    @Column(name = "pay_by_bank_enabled") public boolean payByBankEnabled;
    @Column(name = "bank_last4") public String bankLast4;
    @Column(name = "bank_name") public String bankName;
    @Column(name = "bank_code") public String bankCode;
    @Column(name = "account_name") public String accountName;
    @Column(name = "payout_schedule") public String payoutSchedule = "daily";
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();
}
