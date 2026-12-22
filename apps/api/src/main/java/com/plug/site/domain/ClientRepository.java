package com.plug.site.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClientRepository extends JpaRepository<Client, UUID> {
    List<Client> findByBusinessId(UUID businessId);

    Optional<Client> findByIdAndBusinessId(UUID id, UUID businessId);

    Optional<Client> findByBusinessIdAndCustomerId(UUID businessId, UUID customerId);

    Optional<Client> findByBusinessIdAndPhone(UUID businessId, String phone);

    List<Client> findByCustomerId(UUID customerId);
}
