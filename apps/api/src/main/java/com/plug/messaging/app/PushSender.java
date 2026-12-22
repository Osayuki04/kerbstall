package com.plug.messaging.app;

import java.util.List;
import java.util.Map;

/** Sends push notifications through the Expo push service. */
public interface PushSender {
    record Result(String ticketId, List<String> invalidTokens) {}

    Result send(List<String> tokens, String title, String body, Map<String, Object> data, String category);
}
