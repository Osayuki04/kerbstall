package com.plug.site.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SiteMessageRepository extends JpaRepository<SiteMessage, UUID> {
    List<SiteMessage> findTop200ByBusinessIdOrderByCreatedAtDesc(UUID businessId);

    Optional<SiteMessage> findByIdAndBusinessId(UUID id, UUID businessId);

    @Query("select m from SiteMessage m where m.businessId = ?1 and m.kind = 'signup' and lower(m.email) = lower(?2)")
    Optional<SiteMessage> findSignup(UUID businessId, String email);

    long countByBusinessIdAndKindAndReadAtIsNull(UUID businessId, String kind);

    long countByBusinessIdAndKind(UUID businessId, String kind);
}
