package com.plug.ordering.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** A menu cooked for one day: order by the cut-off, collect (or get delivery) in the window (B25, B26). */
@Entity
@Table(name = "food_drop")
public class FoodDrop {
    public enum Status { draft, live, closed }

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    @Column(name = "location_id") public UUID locationId;
    public String title;
    public String description;
    @Column(name = "drop_date") public LocalDate dropDate;
    @Column(name = "order_cutoff") public Instant orderCutoff;
    @Column(name = "collection_start") public Instant collectionStart;
    @Column(name = "collection_end") public Instant collectionEnd;
    @Column(name = "delivery_enabled") public boolean deliveryEnabled;
    @Column(name = "delivery_radius_km") public BigDecimal deliveryRadiusKm;
    @Column(name = "delivery_fee") public long deliveryFee;
    public String currency;
    @Column(name = "cover_url") public String coverUrl;
    @Enumerated(EnumType.STRING) public Status status = Status.draft;
    @Column(name = "published_at") public Instant publishedAt;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();

    public boolean takingOrders(Instant now) { return status == Status.live && now.isBefore(orderCutoff); }
}
