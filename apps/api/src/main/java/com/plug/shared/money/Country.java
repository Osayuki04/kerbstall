package com.plug.shared.money;

import java.time.ZoneId;

/** Supported markets. The payment, SMS and ID-check providers are chosen from the country. */
public enum Country {
    GB("GBP", "Europe/London", "stripe", "twilio", "stripe_identity", "+44"),
    NG("NGN", "Africa/Lagos", "paystack", "termii", "smile_id", "+234"),
    GH("GHS", "Africa/Accra", "paystack", "termii", "smile_id", "+233");

    public final String currency;
    public final ZoneId zone;
    public final String defaultPaymentProvider;
    public final String smsProvider;
    public final String identityProvider;
    public final String dialCode;

    Country(String currency, String zone, String pay, String sms, String identity, String dialCode) {
        this.currency = currency;
        this.zone = ZoneId.of(zone);
        this.defaultPaymentProvider = pay;
        this.smsProvider = sms;
        this.identityProvider = identity;
        this.dialCode = dialCode;
    }

    public static Country of(String code) { return Country.valueOf(code.trim().toUpperCase()); }

    public static Country fromPhone(String e164) {
        for (Country c : values()) if (e164 != null && e164.startsWith(c.dialCode)) return c;
        return GB;
    }
}
