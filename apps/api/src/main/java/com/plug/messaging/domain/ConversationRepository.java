package com.plug.messaging.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface ConversationRepository extends JpaRepository<Conversation, UUID> {
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Conversation c where c.id = :id")
    Optional<Conversation> lock(UUID id);

    Optional<Conversation> findByBusinessIdAndCustomerIdAndChannel(UUID businessId, UUID customerId, String channel);

    Optional<Conversation> findByBusinessIdAndContactPhoneAndChannelAndCustomerIdIsNull(UUID businessId, String phone, String channel);

    List<Conversation> findByCustomerIdOrderByLastMessageAtDesc(UUID customerId);

    List<Conversation> findByBusinessIdAndArchivedOrderByLastMessageAtDesc(UUID businessId, boolean archived);

    /** WhatsApp replies arrive at Kerbstall's one number; route them to the thread that last wrote to that number. */
    @Query("""
        select c from Conversation c where c.channel = 'whatsapp' and c.contactPhone = :phone
        order by c.lastMessageAt desc limit 1""")
    Optional<Conversation> latestWhatsApp(String phone);
}
