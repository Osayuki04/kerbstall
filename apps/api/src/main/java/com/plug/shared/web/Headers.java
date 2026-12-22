package com.plug.shared.web;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public final class Headers {
    private Headers() {}

    /** Header names are case-insensitive; signature checks look them up in lower case. */
    public static Map<String, String> lower(Map<String, String> headers) {
        Map<String, String> out = new HashMap<>();
        headers.forEach((k, v) -> out.put(k.toLowerCase(Locale.ROOT), v));
        return out;
    }
}
