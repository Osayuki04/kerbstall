package com.plug.shared.text;

/** Small helpers for showing people and businesses. */
public final class Names {
    private Names() {}

    /** "Maya Johnson" -> "MJ"; used for initials avatars. */
    public static String initials(String name) {
        if (name == null || name.isBlank()) return "?";
        String[] parts = name.trim().split("\\s+");
        return (parts[0].substring(0, 1) + (parts.length > 1 ? parts[parts.length - 1].substring(0, 1) : "")).toUpperCase();
    }

    /** Order code shown to people: business initials and the order number, e.g. "MT-208". */
    public static String orderCode(String businessName, long number) {
        String i = initials(businessName);
        return ("?".equals(i) ? "PL" : i) + "-" + number;
    }
}
