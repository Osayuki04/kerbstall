package com.plug.business.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalTime;
import java.util.UUID;

@Entity
@Table(name = "opening_hours")
public class OpeningHours {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "location_id") public UUID locationId;
    @Column(name = "staff_id") public UUID staffId;
    /** ISO weekday, 1 = Monday. */
    public short weekday;
    @Column(name = "start_time") public LocalTime startTime;
    /** An end at or before the start means the shift runs past midnight. */
    @Column(name = "end_time") public LocalTime endTime;
}
