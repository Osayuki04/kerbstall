package com.plug.messaging.app;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Dates and times the way people write them: "Fri 14 Mar, 2:30pm". Always in the business's time zone. */
public final class Formats {
    private Formats() {}

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("EEE d MMM", Locale.UK);

    public static String time(Instant t, ZoneId zone) {
        var z = t.atZone(zone);
        int h = z.getHour() % 12 == 0 ? 12 : z.getHour() % 12;
        String m = z.getMinute() == 0 ? "" : String.format(":%02d", z.getMinute());
        return h + m + (z.getHour() < 12 ? "am" : "pm");
    }

    public static String when(Instant t, ZoneId zone) {
        return DAY.format(t.atZone(zone)) + ", " + time(t, zone);
    }
}
