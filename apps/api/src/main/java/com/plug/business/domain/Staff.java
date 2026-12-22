package com.plug.business.domain;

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
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "staff")
public class Staff {
    public enum Role { owner, manager, staff }
    public static final List<String> PERMISSIONS = List.of("own_calendar", "all_bookings", "payouts", "edit_services");

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    @Column(name = "user_id") public UUID userId;
    @Column(name = "location_id") public UUID locationId;
    @Column(name = "display_name") public String displayName;
    public String title;
    @Enumerated(EnumType.STRING) public Role role = Role.staff;
    @JdbcTypeCode(SqlTypes.JSON) public Map<String, Boolean> permissions = new HashMap<>(Map.of("own_calendar", true, "all_bookings", false, "payouts", false, "edit_services", false));
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(columnDefinition = "uuid[]") public List<UUID> services = new ArrayList<>();
    public String colour;
    public boolean active = true;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();

    public boolean can(String permission) {
        return role == Role.owner || Boolean.TRUE.equals(permissions.get(permission));
    }

    public boolean offers(UUID serviceId) { return services.isEmpty() || services.contains(serviceId); }
}
