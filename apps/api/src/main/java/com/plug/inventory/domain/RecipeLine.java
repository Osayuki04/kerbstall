package com.plug.inventory.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;

/** How much of a supply one unit of a product uses (for cost, margin and supply deduction). */
@Entity
@Table(name = "recipe_line")
public class RecipeLine {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "product_id") public UUID productId;
    @Column(name = "supply_id") public UUID supplyId;
    @Column(name = "qty_per_unit") public BigDecimal qtyPerUnit;
}
