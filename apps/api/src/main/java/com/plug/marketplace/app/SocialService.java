package com.plug.marketplace.app;

import com.plug.business.app.BusinessDirectory;
import com.plug.messaging.app.Notifier;
import com.plug.shared.events.Events;
import com.plug.shared.gdpr.PersonalDataContributor;
import com.plug.shared.spi.CustomerRelationship;
import java.time.ZoneId;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** Saved businesses (the heart on cards) and follows (new-drop alerts). C23. */
@Service
public class SocialService implements CustomerRelationship, PersonalDataContributor {
    private final JdbcClient jdbc;
    private final Notifier notifier;
    private final BusinessDirectory directory;
    private final String web;
    private final com.plug.ordering.app.DropService drops;

    public SocialService(JdbcClient jdbc, Notifier notifier, BusinessDirectory directory, com.plug.ordering.app.DropService drops,
                         @Value("${plug.public-web-url}") String web) {
        this.drops = drops;
        this.jdbc = jdbc;
        this.notifier = notifier;
        this.directory = directory;
        this.web = web;
    }

    @Transactional
    public void favourite(UUID customerId, UUID businessId, boolean on) {
        directory.get(businessId);
        if (on) {
            jdbc.sql("INSERT INTO favourite (customer_id, business_id) VALUES (:c, :b) ON CONFLICT DO NOTHING")
                .param("c", customerId).param("b", businessId).update();
        } else {
            jdbc.sql("DELETE FROM favourite WHERE customer_id = :c AND business_id = :b").param("c", customerId).param("b", businessId).update();
        }
    }

    @Transactional
    public void follow(UUID customerId, UUID businessId, boolean on) {
        directory.get(businessId);
        if (on) {
            jdbc.sql("INSERT INTO follow (customer_id, business_id) VALUES (:c, :b) ON CONFLICT DO NOTHING")
                .param("c", customerId).param("b", businessId).update();
        } else {
            jdbc.sql("DELETE FROM follow WHERE customer_id = :c AND business_id = :b").param("c", customerId).param("b", businessId).update();
        }
    }

    public List<UUID> favourites(UUID customerId) {
        return jdbc.sql("SELECT business_id FROM favourite WHERE customer_id = :c ORDER BY created_at DESC").param("c", customerId).query(UUID.class).list();
    }

    public List<UUID> following(UUID customerId) {
        return jdbc.sql("SELECT business_id FROM follow WHERE customer_id = :c ORDER BY created_at DESC").param("c", customerId).query(UUID.class).list();
    }

    /** Which of these businesses the customer has saved. */
    public Set<UUID> favouriteAmong(UUID customerId, Collection<UUID> businessIds) {
        if (customerId == null || businessIds.isEmpty()) return Set.of();
        return new HashSet<>(jdbc.sql("SELECT business_id FROM favourite WHERE customer_id = :c AND business_id IN (:ids)")
            .param("c", customerId).param("ids", businessIds).query(UUID.class).list());
    }

    public int followerCount(UUID businessId) {
        return jdbc.sql("SELECT count(*) FROM follow WHERE business_id = :b").param("b", businessId).query(Integer.class).single();
    }

    @Override
    public boolean follows(UUID businessId, UUID customerId) {
        return jdbc.sql("SELECT count(*) FROM follow WHERE business_id = :b AND customer_id = :c")
            .param("b", businessId).param("c", customerId).query(Integer.class).single() > 0;
    }

    /** A new drop: every follower gets a push. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.DropPublished e) {
        var b = directory.get(e.businessId());
        String cutoff = com.plug.messaging.app.Formats.when(drops.publicDrop(e.dropId()).orderCutoff(), ZoneId.of(b.timezone()));
        List<UUID> followers = jdbc.sql("SELECT customer_id FROM follow WHERE business_id = :b").param("b", e.businessId()).query(UUID.class).list();
        for (UUID f : followers) {
            notifier.enqueue(Notifier.to(f).template("drop_published").business(e.businessId()).topic("offers")
                .param("business", b.name()).param("title", e.title()).param("cutoff", cutoff).param("link", web + "/" + b.slug())
                .channels("push").ref("drop", e.dropId()).dedupe("drop:" + e.dropId() + ":" + f).feed());
        }
    }

    @Override public String section() { return "saved_and_following"; }

    @Override
    public Object export(UUID userId) {
        return Map.of("favourites", favourites(userId), "following", following(userId),
            "reviews", jdbc.sql("SELECT business_id, rating, body, created_at FROM review WHERE customer_id = :u").param("u", userId).query().listOfRows(),
            "reports", jdbc.sql("SELECT target_type, reason, created_at FROM report WHERE reporter_id = :u").param("u", userId).query().listOfRows());
    }

    @Override
    @Transactional
    public void erase(UUID userId) {
        jdbc.sql("DELETE FROM favourite WHERE customer_id = :u").param("u", userId).update();
        jdbc.sql("DELETE FROM follow WHERE customer_id = :u").param("u", userId).update();
        // Reviews stay (they belong to the business's record) but lose their text and photos.
        jdbc.sql("UPDATE review SET body = NULL, photos = '{}' WHERE customer_id = :u").param("u", userId).update();
        jdbc.sql("UPDATE report SET reporter_id = NULL WHERE reporter_id = :u").param("u", userId).update();
    }

}
