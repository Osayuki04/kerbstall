package com.plug.business.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StaffInviteRepository extends JpaRepository<StaffInvite, UUID> {
    Optional<StaffInvite> findByToken(String token);
}
