package com.plug.messaging.domain;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MessageRepository extends JpaRepository<Message, UUID> {
    List<Message> findByConversationIdAndCreatedAtBeforeOrderByCreatedAtDesc(UUID conversationId, Instant before, Limit limit);

    Optional<Message> findByChannelMessageId(String channelMessageId);

    Optional<Message> findFirstByConversationIdAndSenderOrderByCreatedAtDesc(UUID conversationId, String sender);
}
