package com.plug.messaging.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** A business's switch and settings for one automatic message (B36). No row means the default: on. */
@Entity
@Table(name = "automation")
public class Automation {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String kind;
    public boolean enabled = true;
    @JdbcTypeCode(SqlTypes.JSON) public Map<String, Object> settings = new HashMap<>();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();
}
