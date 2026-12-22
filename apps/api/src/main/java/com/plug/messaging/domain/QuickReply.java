package com.plug.messaging.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Saved answers a business taps to reply fast (B35). */
@Entity
@Table(name = "quick_reply")
public class QuickReply {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String title;
    public String body;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
}
