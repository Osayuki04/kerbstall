package com.plug.messaging.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "message")
public class Message {
    @Id @GeneratedValue(strategy = GenerationType.UUID) public UUID id;
    @Column(name = "conversation_id") public UUID conversationId;
    /** business | customer | system */
    public String sender;
    @Column(name = "sender_user_id") public UUID senderUserId;
    public String body;
    /** [{"url","type","name"}] */
    @JdbcTypeCode(SqlTypes.JSON) public List<Map<String, Object>> attachments = new ArrayList<>();
    @Column(name = "channel_message_id") public String channelMessageId;
    @Column(name = "delivery_status") public String deliveryStatus = "sent";
    @Column(name = "created_at", updatable = false) public Instant createdAt = Instant.now();
}
