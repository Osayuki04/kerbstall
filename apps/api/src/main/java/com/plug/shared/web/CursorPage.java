package com.plug.shared.web;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;

/**
 * Cursor pagination. The cursor encodes the sort key and id of the last item so pages stay stable while new rows arrive.
 */
public record CursorPage<T>(List<T> items, String nextCursor) {

    public record Cursor(Instant at, UUID id) {
        public String encode() {
            return Base64.getUrlEncoder().withoutPadding()
                .encodeToString((at.toEpochMilli() + ":" + id).getBytes(StandardCharsets.UTF_8));
        }

        public static Cursor decode(String s) {
            if (s == null || s.isBlank()) return null;
            try {
                String[] parts = new String(Base64.getUrlDecoder().decode(s), StandardCharsets.UTF_8).split(":", 2);
                return new Cursor(Instant.ofEpochMilli(Long.parseLong(parts[0])), UUID.fromString(parts[1]));
            } catch (RuntimeException e) {
                throw com.plug.shared.error.ApiException.badRequest("bad-cursor", "The cursor is not valid");
            }
        }
    }

    /** Builds a page from {@code limit + 1} fetched rows. */
    public static <T> CursorPage<T> of(List<T> rows, int limit, Function<T, Cursor> cursorOf) {
        if (rows.size() <= limit) return new CursorPage<>(rows, null);
        List<T> page = rows.subList(0, limit);
        return new CursorPage<>(List.copyOf(page), cursorOf.apply(page.get(limit - 1)).encode());
    }

    public <R> CursorPage<R> map(Function<T, R> f) { return new CursorPage<>(items.stream().map(f).toList(), nextCursor); }

    public static int clampLimit(Integer limit) { return limit == null ? 20 : Math.max(1, Math.min(limit, 100)); }
}
