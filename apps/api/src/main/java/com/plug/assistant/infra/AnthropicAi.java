package com.plug.assistant.infra;

import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.models.beta.AnthropicBeta;
import com.anthropic.models.beta.messages.BetaMessage;
import com.anthropic.models.beta.messages.BetaOutputConfig;
import com.anthropic.models.beta.messages.BetaStopReason;
import com.anthropic.models.beta.messages.MessageCreateParams;
import com.plug.assistant.app.AiClient;
import java.time.Duration;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Claude through the official Java SDK. Thinking stays adaptive (the default); depth is set with effort. Server-side
 * refusal fallbacks are on, so a declined request is retried on a fallback model inside the same call.
 */
@Component
@Profile("!fake-ai")
public class AnthropicAi implements AiClient {
    private static final Logger log = LoggerFactory.getLogger(AnthropicAi.class);
    private final String apiKey;
    private final String model;
    private volatile AnthropicClient client;

    public AnthropicAi(@Value("${plug.ai.anthropic-api-key}") String apiKey, @Value("${plug.ai.model}") String model) {
        this.apiKey = apiKey;
        this.model = model;
    }

    private AnthropicClient client() {
        if (apiKey == null || apiKey.isBlank()) throw new IllegalStateException("ANTHROPIC_API_KEY is not set; see docs/RUNBOOK.md");
        if (client == null) {
            synchronized (this) {
                if (client == null) client = AnthropicOkHttpClient.builder().apiKey(apiKey).timeout(Duration.ofSeconds(60)).build();
            }
        }
        return client;
    }

    @Override
    public Completion complete(String system, String user, int maxTokens, Effort effort) {
        MessageCreateParams params = MessageCreateParams.builder()
            .model(model)
            .maxTokens(maxTokens)
            .system(system)
            .addUserMessage(user)
            .outputConfig(BetaOutputConfig.builder()
                .effort(effort == Effort.low ? BetaOutputConfig.Effort.LOW : BetaOutputConfig.Effort.MEDIUM).build())
            .fallbacksDefault()
            .addBeta(AnthropicBeta.SERVER_SIDE_FALLBACK_2026_07_01)
            .build();
        BetaMessage res;
        try {
            res = client().beta().messages().create(params);
        } catch (AnthropicServiceException e) {
            log.warn("Claude request failed: status {}", e.statusCode());
            throw new Unavailable("The assistant is busy. Try again in a minute.");
        }
        if (res.stopReason().filter(r -> r.equals(BetaStopReason.REFUSAL)).isPresent()) {
            throw new Unavailable("The assistant can't help with that one.");
        }
        String text = res.content().stream().flatMap(b -> b.text().stream()).map(t -> t.text())
            .collect(Collectors.joining("\n")).strip();
        if (text.isEmpty()) throw new Unavailable("The assistant didn't have an answer. Try asking another way.");
        return new Completion(text, res.model().asString(), res.usage().inputTokens(), res.usage().outputTokens());
    }
}
