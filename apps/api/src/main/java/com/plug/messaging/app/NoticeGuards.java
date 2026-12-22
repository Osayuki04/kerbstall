package com.plug.messaging.app;

import com.plug.booking.app.BookingQueries;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Checks, at send time, that a delayed message still makes sense. */
@Component
public class NoticeGuards {
    /** Reminders: only while the booking is still on. */
    public static final String APPOINTMENT_CONFIRMED = "appointment_confirmed";
    /** Review requests: only for visits that happened (not no-shows or cancellations). */
    public static final String APPOINTMENT_COMPLETED = "appointment_completed";
    /** Abandoned-booking nudge: not if they have booked with the business since. */
    public static final String NOT_REBOOKED = "not_rebooked";

    private final BookingQueries bookings;

    public NoticeGuards(BookingQueries bookings) { this.bookings = bookings; }

    public boolean passes(String guard, UUID businessId, UUID userId, String refType, UUID refId, Instant queuedAt) {
        return switch (guard) {
            case APPOINTMENT_CONFIRMED -> refId != null && bookings.status(refId).filter("confirmed"::equals).isPresent();
            case APPOINTMENT_COMPLETED -> refId != null && bookings.status(refId).filter("completed"::equals).isPresent();
            case NOT_REBOOKED -> userId != null && businessId != null && !bookings.bookedSince(businessId, userId, queuedAt);
            default -> true;
        };
    }
}
