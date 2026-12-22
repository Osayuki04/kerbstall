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
@Table(name = "time_off")
public class TimeOff {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "staff_id") public UUID staffId;
    @Column(name = "start_at") public Instant startAt;
    @Column(name = "end_at") public Instant endAt;
    public String reason;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
}
