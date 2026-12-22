package com.plug.ordering.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** A collection or delivery window with a cap on orders. orders_count only changes through conditional UPDATEs. */
@Entity
@Table(name = "fulfilment_slot")
public class FulfilmentSlot {
    public enum Type { collection, delivery }

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "drop_id") public UUID dropId;
    @Column(name = "business_id") public UUID businessId;
    @Column(name = "start_at") public Instant startAt;
    @Column(name = "end_at") public Instant endAt;
    @Enumerated(EnumType.STRING) public Type type;
    @Column(name = "max_orders") public int maxOrders;
    @Column(name = "orders_count", updatable = false) public int ordersCount;
}
