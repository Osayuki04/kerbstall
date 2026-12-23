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
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** A short link (kerbstall.com/s/CODE) shared to a story, chat or printed QR, counting clicks and what they turned into. */
@Entity
@Table(name = "story_link")
public class StoryLink {
    public enum Target { profile, drop, service, shop, product }
    public enum Template { profile, menu, item, sold_out_soon, poster }
    public enum Channel { snapchat, instagram, whatsapp, tiktok, link, qr }

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    public String code;
    @Enumerated(EnumType.STRING) public Target target;
    @Column(name = "target_id") public UUID targetId;
    @Enumerated(EnumType.STRING) public Template template = Template.profile;
    @Enumerated(EnumType.STRING) public Channel channel = Channel.link;
    @JdbcTypeCode(SqlTypes.JSON) public Map<String, Object> utm = new HashMap<>();
    @Column(insertable = false, updatable = false) public int clicks;
    @Column(insertable = false, updatable = false) public int orders;
    @Column(insertable = false, updatable = false) public int bookings;
    @Column(insertable = false, updatable = false) public long revenue;
    @Column(name = "last_click_at", insertable = false, updatable = false) public Instant lastClickAt;
    @Column(name = "created_at", insertable = false, updatable = false) public Instant createdAt;
}
