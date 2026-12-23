package com.plug.site.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** A business's site (B18, B43): the builder's draft and published document, and the custom domain. */
@Entity
@Table(name = "site")
public class Site {
    public enum DomainStatus { none, pending, active, failed }

    /** Sections in page order. */
    public static final List<String> SECTION_TYPES = List.of("hero", "services", "shop", "drops", "gallery", "reviews", "about", "team", "location");

    @Id @Column(name = "business_id") public UUID businessId;
    @JdbcTypeCode(SqlTypes.JSON) public List<Map<String, Object>> sections = new ArrayList<>();
    public String headline;
    @Column(name = "custom_domain") public String customDomain;
    @Enumerated(EnumType.STRING) @Column(name = "domain_status") public DomainStatus domainStatus = DomainStatus.none;
    @JdbcTypeCode(SqlTypes.JSON) @Column(name = "domain_records") public List<Map<String, Object>> domainRecords;
    @Column(name = "cf_hostname_id") public String cfHostnameId;
    public boolean published = true;
    @Column(name = "domain_requested_at") public Instant domainRequestedAt;
    @Column(name = "domain_checked_at") public Instant domainCheckedAt;
    @Column(name = "domain_error") public String domainError;
    /** The builder's working copy and the published copy (see SiteDocument). Null until first saved. */
    @JdbcTypeCode(SqlTypes.JSON) public Map<String, Object> draft;
    @JdbcTypeCode(SqlTypes.JSON) public Map<String, Object> content;
    @Column(name = "published_at") public Instant publishedAt;
    @Column(name = "draft_saved_at") public Instant draftSavedAt;
    @Column(name = "updated_at", insertable = false, updatable = false) public Instant updatedAt;
}
