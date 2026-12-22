package com.plug.business.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "staff_invite")
public class StaffInvite {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "staff_id") public UUID staffId;
    public String phone;
    public String email;
    public String token;
    @Column(name = "expires_at") public Instant expiresAt;
    @Column(name = "accepted_at") public Instant acceptedAt;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
}
