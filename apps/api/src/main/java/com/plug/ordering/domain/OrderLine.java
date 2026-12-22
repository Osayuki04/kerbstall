package com.plug.ordering.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** One line of an order. Name and prices are copied at purchase time. */
@Entity
@Table(name = "order_line")
public class OrderLine {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "order_id") public UUID orderId;
    @Column(name = "product_id") public UUID productId;
    @Column(name = "variant_id") public UUID variantId;
    @Column(name = "drop_item_id") public UUID dropItemId;
    public String name;
    /** [{"id","name","price"}], price per unit. */
    @JdbcTypeCode(SqlTypes.JSON) public List<Map<String, Object>> addons = new ArrayList<>();
    public int qty;
    @Column(name = "unit_price") public long unitPrice;

    public long addonsPerUnit() {
        return addons.stream().mapToLong(a -> ((Number) a.getOrDefault("price", 0)).longValue()).sum();
    }

    public long lineTotal() { return (unitPrice + addonsPerUnit()) * qty; }
}
