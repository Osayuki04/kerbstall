package com.plug.catalog.domain;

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
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** A bookable service (table "service"). Named ServiceOffering to avoid clashing with Spring's @Service. */
@Entity
@Table(name = "service")
public class ServiceOffering {
    public enum DepositType { none, fixed, percent }

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String name;
    public String description;
    public String category;
    @Column(name = "duration_min") public int durationMin;
    @Column(name = "buffer_min") public int bufferMin;
    public long price;
    public String currency;
    @Column(name = "price_from") public boolean priceFrom;
    @Column(name = "deposit_type") @Enumerated(EnumType.STRING) public DepositType depositType = DepositType.none;
    @Column(name = "deposit_value") public long depositValue;
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(columnDefinition = "text[]") public List<String> photos = new ArrayList<>();
    @Column(name = "sort_order") public int sortOrder;
    public boolean active = true;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();

    /** Deposit in minor units for a given total (the total includes add-ons). */
    public long depositFor(long total) {
        return switch (depositType) {
            case none -> 0;
            case fixed -> Math.min(depositValue, total);
            case percent -> Math.floorDiv(total * depositValue + 50, 100);
        };
    }
}
