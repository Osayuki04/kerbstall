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
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "bundle")
public class Bundle {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String name;
    public String description;
    /** [{"type":"service|product","id":"...","qty":1}] */
    @JdbcTypeCode(SqlTypes.JSON) public List<Map<String, Object>> items = new ArrayList<>();
    public long price;
    public long saving;
    public boolean active = true;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
}
