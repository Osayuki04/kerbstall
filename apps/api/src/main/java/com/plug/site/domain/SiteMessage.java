package com.plug.site.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** A message from a site's contact form, or an email from its sign-up. */
@Entity
@Table(name = "site_message")
public class SiteMessage {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    /** contact or signup. */
    public String kind;
    public String name;
    public String email;
    public String phone;
    public String message;
    public String page;
    @Column(name = "created_at", insertable = false, updatable = false) public Instant createdAt;
    @Column(name = "read_at") public Instant readAt;
}
