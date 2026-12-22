package com.plug.inventory.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** A raw ingredient or material (B33), e.g. "Basmati rice" in kg. */
@Entity
@Table(name = "supply")
public class Supply {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String name;
    public String unit;
    @Column(name = "qty_on_hand") public BigDecimal qtyOnHand = BigDecimal.ZERO;
    @Column(name = "low_at") public BigDecimal lowAt = BigDecimal.ZERO;
    @Column(name = "cost_per_unit") public Long costPerUnit;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();

    public boolean low() { return qtyOnHand.compareTo(lowAt) <= 0; }
}
