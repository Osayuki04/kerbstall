package com.plug.promotions.domain;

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
@Table(name = "discount_code")
public class DiscountCode {
    public enum Type { percent, fixed }
    public enum Audience { everyone, first_visit, followers }

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String code;
    @Enumerated(EnumType.STRING) public Type type;
    public long value;
    @Column(name = "min_spend") public long minSpend;
    @Column(name = "applies_to") public String appliesTo = "all";
    @Enumerated(EnumType.STRING) public Audience audience = Audience.everyone;
    @Column(name = "starts_at") public Instant startsAt = Instant.now();
    @Column(name = "ends_at") public Instant endsAt;
    @Column(name = "max_uses") public Integer maxUses;
    public int uses;
    public boolean active = true;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();

    public long discountOn(long subtotal) {
        long d = type == Type.percent ? Math.floorDiv(subtotal * value + 50, 100) : value;
        return Math.min(d, subtotal);
    }
}
