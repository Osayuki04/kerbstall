package com.plug.assistant.infra;

import com.plug.assistant.app.AiClient;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Local and test stand-in. Turns the "Label: value" facts in the request into plain sentences so screens read like
 * the real thing, and reports token counts from the text length so usage logging and quotas behave as in production.
 */
@Component
@Profile("fake-ai")
public class FakeAi implements AiClient {
    @Override
    public Completion complete(String system, String user, int maxTokens, Effort effort) {
        String facts = user.lines()
            .map(String::strip)
            .filter(l -> l.contains(": ") && !l.endsWith(":") && !l.startsWith("Headline"))
            .map(l -> l.endsWith(".") ? l : l + ".")
            .limit(3)
            .collect(java.util.stream.Collectors.joining(" "));
        String first = user.lines().filter(l -> !l.isBlank()).findFirst().orElse("").strip();
        String text = facts.isEmpty() ? (first.length() > 160 ? first.substring(0, 160) : first) : facts;
        return new Completion(text, "fake-claude", (system.length() + user.length()) / 4, text.length() / 4);
    }
}
