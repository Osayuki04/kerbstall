package com.plug.marketplace.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Someone flagged a business, review, message or user for the admin team. */
@Entity
@Table(name = "report")
public class Report {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "reporter_id") public UUID reporterId;
    @Column(name = "target_type") public String targetType;
    @Column(name = "target_id") public UUID targetId;
    public String reason;
    public String status = "open";
    @Column(name = "resolved_by") public UUID resolvedBy;
    public String resolution;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "resolved_at") public Instant resolvedAt;
}
