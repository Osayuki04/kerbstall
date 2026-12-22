package com.plug.messaging.app;

import java.util.List;

/** WhatsApp Cloud API: free-form text inside the 24-hour window, approved templates outside it. */
public interface WhatsAppClient {
    String sendText(String toE164, String body);

    String sendTemplate(String toE164, String template, String language, List<String> params);

    /** Checks X-Hub-Signature-256 against the app secret. */
    boolean verifySignature(String rawBody, String signatureHeader);
}
