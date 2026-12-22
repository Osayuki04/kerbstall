package com.plug.identity.domain;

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
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "verification")
public class Verification {
    public enum Type { phone, email, id_document, selfie, address, licence, food_registration, bank }
    public enum Status { pending, approved, rejected, needs_info }

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "user_id") public UUID userId;
    @Column(name = "business_id") public UUID businessId;
    @Enumerated(EnumType.STRING) public Type type;
    @Enumerated(EnumType.STRING) public Status status = Status.pending;
    public String provider;
    @Column(name = "provider_ref") public String providerRef;
    @Column(name = "reviewer_id") public UUID reviewerId;
    public String notes;
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(columnDefinition = "text[]") public List<String> documents = new ArrayList<>();
    @JdbcTypeCode(SqlTypes.JSON) public Map<String, Object> details = new HashMap<>();
    @Column(name = "submitted_at") public Instant submittedAt = Instant.now();
    @Column(name = "decided_at") public Instant decidedAt;
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();
}
