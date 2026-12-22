package com.plug.messaging.app;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** C19: the in-app notification list. */
@Service
public class NotificationFeed {
    public record Item(UUID id, String kind, String title, String body, Map<String, Object> data, boolean read, Instant createdAt) {}

    public record Page(List<Item> items, int unread, Instant nextBefore) {}

    private final JdbcClient jdbc;
    private final ObjectMapper mapper;

    public NotificationFeed(JdbcClient jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public Page list(UUID userId, Instant before, int limit) {
        int n = Math.min(Math.max(limit, 1), 100);
        List<Item> items = jdbc.sql("""
            SELECT id, kind, title, body, data, read_at, created_at FROM notification
            WHERE user_id = :u AND created_at < :b ORDER BY created_at DESC LIMIT :n""")
            .param("u", userId).param("b", Timestamp.from(before == null ? Instant.now().plusSeconds(1) : before)).param("n", n)
            .query((rs, i) -> new Item(rs.getObject("id", UUID.class), rs.getString("kind"), rs.getString("title"), rs.getString("body"),
                parse(rs.getString("data")), rs.getTimestamp("read_at") != null, rs.getTimestamp("created_at").toInstant()))
            .list();
        return new Page(items, unread(userId), items.size() == n ? items.getLast().createdAt() : null);
    }

    public int unread(UUID userId) {
        return jdbc.sql("SELECT count(*) FROM notification WHERE user_id = :u AND read_at IS NULL").param("u", userId).query(Integer.class).single();
    }

    /** Marks the given ones read, or all of them when ids is empty. */
    @Transactional
    public int markRead(UUID userId, List<UUID> ids) {
        if (ids == null || ids.isEmpty()) {
            return jdbc.sql("UPDATE notification SET read_at = now() WHERE user_id = :u AND read_at IS NULL").param("u", userId).update();
        }
        return jdbc.sql("UPDATE notification SET read_at = now() WHERE user_id = :u AND id IN (:ids) AND read_at IS NULL")
            .param("u", userId).param("ids", ids).update();
    }

    private Map<String, Object> parse(String s) {
        try {
            return mapper.readValue(s, new TypeReference<>() {});
        } catch (Exception e) {
            return Map.of();
        }
    }
}
