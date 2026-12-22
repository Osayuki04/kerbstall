package com.plug.shared.text;

import com.plug.shared.money.Country;

/** Phone numbers are stored in E.164 so a walk-in client typed in by hand matches the same person later. */
public final class Phones {
    private Phones() {}

    /** "07700 900123" in GB gives "+447700900123". Returns null when it cannot be a phone number. */
    public static String normalise(String raw, String country) {
        if (raw == null) return null;
        String s = raw.replaceAll("[\\s().-]", "");
        if (s.isEmpty()) return null;
        if (s.startsWith("00")) s = "+" + s.substring(2);
        if (!s.startsWith("+")) {
            Country c = country == null ? Country.GB : Country.of(country);
            s = c.dialCode + (s.startsWith("0") ? s.substring(1) : s);
        }
        return s.matches("^\\+[1-9]\\d{7,14}$") ? s : null;
    }

    /** "+447700900123" gives "07700 900123" for the business's own country, otherwise the E.164 form. */
    public static String display(String e164, String country) {
        if (e164 == null) return null;
        Country c = country == null ? Country.GB : Country.of(country);
        if (!e164.startsWith(c.dialCode)) return e164;
        String local = "0" + e164.substring(c.dialCode.length());
        if (c == Country.GB && local.length() == 11) return local.substring(0, 5) + " " + local.substring(5);
        if (local.length() == 11) return local.substring(0, 4) + " " + local.substring(4, 7) + " " + local.substring(7);
        return local;
    }
}
