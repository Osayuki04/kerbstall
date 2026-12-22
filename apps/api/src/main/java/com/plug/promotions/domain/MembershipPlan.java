package com.plug.promotions.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "membership_plan")
public class MembershipPlan {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String name;
    public String description;
    @Column(name = "interval") public String interval;
    public long price;
    public String currency;
    /** {"serviceIds":[...],"sessionsPerInterval":2,"discountPercent":10} */
    @JdbcTypeCode(SqlTypes.JSON) public Map<String, Object> includes = new HashMap<>();
    @Column(name = "provider_price_id") public String providerPriceId;
    public boolean active = true;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();

    @SuppressWarnings("unchecked")
    public boolean covers(UUID serviceId) {
        Object ids = includes.get("serviceIds");
        return ids instanceof List<?> l && l.stream().map(String::valueOf).anyMatch(serviceId.toString()::equals);
    }

    public int sessionsPerInterval() {
        Object n = includes.get("sessionsPerInterval");
        return n instanceof Number num ? num.intValue() : 0;
    }

    public int discountPercent() {
        Object n = includes.get("discountPercent");
        return n instanceof Number num ? Math.max(0, Math.min(100, num.intValue())) : 0;
    }
}
