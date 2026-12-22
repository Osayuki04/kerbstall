package com.plug.site.domain;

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

/** An entry in a business's client book (B15, B34). Either an app customer or a walk-in known by phone. */
@Entity
@Table(name = "client")
public class Client {
    public enum Source { booking, order, manual }

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    @Column(name = "customer_id") public UUID customerId;
    public String name;
    public String phone;
    public String email;
    public String notes;
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(columnDefinition = "text[]") public List<String> tags = new ArrayList<>();
    @Enumerated(EnumType.STRING) public Source source = Source.booking;
    @Column(name = "created_at", insertable = false, updatable = false) public Instant createdAt;
}
