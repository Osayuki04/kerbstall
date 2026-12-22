package com.plug.business.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;

public interface BusinessRepository extends JpaRepository<Business, UUID> {
    Optional<Business> findBySlug(String slug);
    boolean existsBySlug(String slug);
    List<Business> findByOwnerId(UUID ownerId);
    List<Business> findByStatus(Business.Status status);

    @Query("SELECT b FROM Business b WHERE (:status IS NULL OR b.status = :status) AND (:q IS NULL OR lower(b.name) LIKE :q OR b.slug LIKE :q) ORDER BY b.createdAt DESC")
    java.util.List<Business> adminSearch(Business.Status status, String q, Pageable page);
}
