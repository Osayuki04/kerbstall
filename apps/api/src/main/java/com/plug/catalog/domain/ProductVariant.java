package com.plug.catalog.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "product_variant")
public class ProductVariant {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "product_id") public UUID productId;
    public String name;
    @Column(name = "price_delta") public long priceDelta;
    public String sku;
    @Column(name = "sort_order") public int sortOrder;
    public boolean active = true;
}
