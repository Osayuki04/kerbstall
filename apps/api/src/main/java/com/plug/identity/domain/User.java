package com.plug.identity.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "app_user")
public class User {
    public enum Mode { customer, business }

    @Id public UUID id;
    public String username;
    @Column(name = "password_hash") public String passwordHash;
    @Column(name = "password_changed_at") public Instant passwordChangedAt;
    @Column(name = "email_verified_at") public Instant emailVerifiedAt;
    public String phone;
    public String email;
    public String name;
    @Column(name = "avatar_url") public String avatarUrl;
    public String country = "GB";
    @Column(name = "default_mode") @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING) public Mode defaultMode = Mode.customer;
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(columnDefinition = "text[]") public List<String> interests = new ArrayList<>();
    @Column(name = "home_lat") public Double homeLat;
    @Column(name = "home_lng") public Double homeLng;
    @Column(name = "stripe_customer_id") public String stripeCustomerId;
    @Column(name = "marketing_opt_in") public boolean marketingOptIn;
    @Column(name = "deleted_at") public Instant deletedAt;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();

    public String firstName() {
        if (name == null || name.isBlank()) return "there";
        return name.trim().split("\\s+")[0];
    }
}
