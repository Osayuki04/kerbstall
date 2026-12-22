package com.plug.assistant.app;

/** Text generation for the assistant (Claude in production, a fixed stand-in locally and in tests). */
public interface AiClient {
    enum Effort { low, medium }

    record Completion(String text, String model, long inputTokens, long outputTokens) {}

    /** Thrown when the model declined or no answer could be produced; the caller shows a plain message. */
    class Unavailable extends RuntimeException {
        public Unavailable(String message) { super(message); }
    }

    Completion complete(String system, String user, int maxTokens, Effort effort);
}
