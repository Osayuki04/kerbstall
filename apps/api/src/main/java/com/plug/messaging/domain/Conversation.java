package com.plug.messaging.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/** One thread between a business and a customer (or a WhatsApp contact without an account). */
@Entity
@Table(name = "conversation")
public class Conversation {
    public static final Duration WHATSAPP_WINDOW = Duration.ofHours(24);

    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "business_id") public UUID businessId;
    @Column(name = "customer_id") public UUID customerId;
    @Column(name = "contact_name") public String contactName;
    @Column(name = "contact_phone") public String contactPhone;
    /** plug | booking_page | whatsapp */
    public String channel;
    @Column(name = "last_message_at") public Instant lastMessageAt = Instant.now();
    @Column(name = "last_message_preview") public String lastMessagePreview;
    @Column(name = "last_inbound_at") public Instant lastInboundAt;
    @Column(name = "unread_business") public int unreadBusiness;
    @Column(name = "unread_customer") public int unreadCustomer;
    public boolean archived;
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();

    /** WhatsApp allows free-form replies only within 24 hours of the customer's last message. */
    public boolean windowOpen(Instant now) {
        return !"whatsapp".equals(channel) || (lastInboundAt != null && now.isBefore(lastInboundAt.plus(WHATSAPP_WINDOW)));
    }

    public Instant windowClosesAt() { return lastInboundAt == null ? null : lastInboundAt.plus(WHATSAPP_WINDOW); }
}
