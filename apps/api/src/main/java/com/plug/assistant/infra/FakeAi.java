package com.plug.assistant.infra;

import com.plug.assistant.app.AiClient;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Local and test stand-in. Echoes the first line of the request so screens show something sensible, and reports
 * token counts from the text length so usage logging and quotas behave as in production.
 */
@Component
@Profile("fake-ai")
public class FakeAi implements AiClient {
    @Override
    public Completion complete(String system, String user, int maxTokens, Effort effort) {
        String first = user.lines().filter(l -> !l.isBlank()).findFirst().orElse("").strip();
        String text = "[Draft] " + (first.length() > 160 ? first.substring(0, 160) : first);
        return new Completion(text, "fake-claude", (system.length() + user.length()) / 4, text.length() / 4);
    }
}
