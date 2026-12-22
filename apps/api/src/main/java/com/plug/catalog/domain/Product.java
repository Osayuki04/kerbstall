package com.plug.catalog.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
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
@Table(name = "product")
public class Product {
    public enum Kind { food, item }

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    @Enumerated(EnumType.STRING) public Kind kind;
    public String name;
    public String description;
    public long price;
    public Long cost;
    public String currency;
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(columnDefinition = "text[]") public List<String> photos = new ArrayList<>();
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(columnDefinition = "text[]") public List<String> allergens = new ArrayList<>();
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(columnDefinition = "text[]") public List<String> dietary = new ArrayList<>();
    @Column(name = "track_stock") public boolean trackStock = true;
    public String sku;
    @Column(name = "sort_order") public int sortOrder;
    public boolean active = true;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();
}
