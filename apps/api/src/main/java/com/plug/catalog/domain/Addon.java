package com.plug.catalog.domain;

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

@Entity
@Table(name = "addon")
public class Addon {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String name;
    public long price;
    @Column(name = "duration_min") public int durationMin;
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(name = "service_ids", columnDefinition = "uuid[]") public List<UUID> serviceIds = new ArrayList<>();
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(name = "product_ids", columnDefinition = "uuid[]") public List<UUID> productIds = new ArrayList<>();
    public boolean active = true;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();

    public boolean appliesToService(UUID id) { return serviceIds.contains(id); }
    public boolean appliesToProduct(UUID id) { return productIds.contains(id); }
}
