package com.plug.site.domain;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SiteRepository extends JpaRepository<Site, UUID> {
    Optional<Site> findByCustomDomain(String customDomain);

    @Query("SELECT s FROM Site s WHERE s.domainStatus = com.plug.site.domain.Site.DomainStatus.pending "
        + "AND (s.domainCheckedAt IS NULL OR s.domainCheckedAt < :before) ORDER BY s.domainCheckedAt NULLS FIRST")
    List<Site> pendingDomains(Instant before);
}
