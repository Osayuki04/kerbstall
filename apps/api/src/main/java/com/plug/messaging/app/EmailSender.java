package com.plug.messaging.app;

/** Sends email: Resend in production, SMTP (Mailpit) locally. */
public interface EmailSender {
    /** @return the provider's message id, or null */
    String send(String to, String subject, String text, String html);
}
