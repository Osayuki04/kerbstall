package com.plug.business.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "business")
public class Business {
    public enum Type { service, food, products, mixed }
    public enum Setup { solo, team, multi_location }
    public enum Status { draft, in_review, live, suspended }
    public enum Plan { free, pro }
    public enum TabLayout { auto, services, food }
    public enum Theme { studio, evening, market, editorial }

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "owner_id") public UUID ownerId;
    public String slug;
    public String name;
    @Enumerated(EnumType.STRING) public Type type;
    @Enumerated(EnumType.STRING) public Setup setup = Setup.solo;
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(columnDefinition = "text[]") public List<String> categories = new ArrayList<>();
    public String bio;
    public String phone;
    public String email;
    public String instagram;
    public String country;
    public String currency;
    public String timezone;
    @Enumerated(EnumType.STRING) public Status status = Status.draft;
    @Enumerated(EnumType.STRING) public Plan plan = Plan.free;
    @Column(name = "tab_layout") @Enumerated(EnumType.STRING) public TabLayout tabLayout = TabLayout.auto;
    @Column(name = "hygiene_rating") public Short hygieneRating;
    @Column(name = "food_reg_number") public String foodRegNumber;
    @Column(name = "food_reg_council") public String foodRegCouncil;
    @Column(name = "allergen_info_confirmed") public boolean allergenInfoConfirmed;
    @Column(name = "brand_colour") public String brandColour = "#0B0B0B";
    @Enumerated(EnumType.STRING) public Theme theme = Theme.studio;
    @Column(name = "show_powered_by") public boolean showPoweredBy = true;
    @Column(name = "cover_url") public String coverUrl;
    @Column(name = "logo_url") public String logoUrl;
    @JdbcTypeCode(SqlTypes.ARRAY) @Column(columnDefinition = "text[]") public List<String> photos = new ArrayList<>();
    @JdbcTypeCode(SqlTypes.JSON) @Column(name = "cancellation_policy") public Map<String, Object> cancellationPolicy = new HashMap<>(Map.of("freeCancelHours", 24, "keepDepositInside", true, "noShowKeepsDeposit", true));
    @JdbcTypeCode(SqlTypes.JSON) @Column(name = "deposit_rule") public Map<String, Object> depositRule = new HashMap<>(Map.of("type", "service"));
    @Column(name = "min_notice_minutes") public int minNoticeMinutes = 120;
    @Column(name = "max_advance_days") public int maxAdvanceDays = 60;
    @Column(name = "cash_enabled") public boolean cashEnabled;
    @Column(name = "auto_accept") public boolean autoAccept = true;
    @Column(name = "rating_avg") public BigDecimal ratingAvg = BigDecimal.ZERO;
    @Column(name = "rating_count") public int ratingCount;
    @Column(name = "reply_minutes") public Integer replyMinutes;
    @Column(name = "verified_at") public Instant verifiedAt;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
    @Column(name = "updated_at") public Instant updatedAt = Instant.now();

    public boolean sellsFood() { return type == Type.food || categories.contains("food") || categories.contains("bakery"); }

    public String effectiveTabs() {
        if (tabLayout != TabLayout.auto) return tabLayout.name();
        return (type == Type.food || type == Type.products) ? "food" : "services";
    }
}
