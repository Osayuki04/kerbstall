package com.plug.messaging.app;

/** Sends a text message. Twilio for the UK, Termii for Nigeria and Ghana; a fake under "fake-messaging". */
public interface SmsProvider {
    String name();

    /** @return the provider's message id */
    String send(String toE164, String body);
}
