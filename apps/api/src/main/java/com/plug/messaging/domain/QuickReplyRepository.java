package com.plug.messaging.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface QuickReplyRepository extends JpaRepository<QuickReply, UUID> {
    List<QuickReply> findByBusinessIdOrderByTitleAsc(UUID businessId);
}
