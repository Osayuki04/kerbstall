package com.plug.site.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StoryLinkRepository extends JpaRepository<StoryLink, UUID> {
    Optional<StoryLink> findByCode(String code);

    List<StoryLink> findByBusinessIdOrderByCreatedAtDesc(UUID businessId);

    Optional<StoryLink> findFirstByBusinessIdAndTargetAndTargetIdAndTemplateAndChannel(UUID businessId, StoryLink.Target target,
        UUID targetId, StoryLink.Template template, StoryLink.Channel channel);
}
