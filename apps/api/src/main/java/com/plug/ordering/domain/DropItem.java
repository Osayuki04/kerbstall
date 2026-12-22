package com.plug.ordering.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

/** One dish on a drop and how many plates are left. qty_left only changes through conditional UPDATEs. */
@Entity
@Table(name = "drop_item")
public class DropItem {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "drop_id") public UUID dropId;
    @Column(name = "product_id") public UUID productId;
    @Column(name = "qty_total") public int qtyTotal;
    @Column(name = "qty_left", insertable = true, updatable = false) public int qtyLeft;
    /** Overrides the product price for this drop. */
    public Long price;
}
