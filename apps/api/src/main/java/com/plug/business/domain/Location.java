package com.plug.business.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "location")
public class Location {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String name;
    @Column(name = "address_line1") public String addressLine1;
    @Column(name = "address_line2") public String addressLine2;
    public String city;
    public String postcode;
    public String country;
    @Column(name = "area_label") public String areaLabel;
    public double lat;
    public double lng;
    public String timezone;
    public boolean mobile;
    @Column(name = "travel_radius_km") public BigDecimal travelRadiusKm;
    @Column(name = "is_main") public boolean main;
    @Column(name = "shared_services") public boolean sharedServices = true;
    @Column(name = "shared_clients") public boolean sharedClients = true;
    @Column(name = "separate_stock") public boolean separateStock;
    @Column(name = "photo_url") public String photoUrl;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
}
