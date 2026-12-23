package com.plug.messaging.app;

import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Every message Kerbstall sends, in plain words. {@code {name}} placeholders are filled from the notice's params; a
 * missing param is left out cleanly. Texts stay short: SMS segments cost money, and the lock screen cuts long pushes.
 */
public final class Templates {
    private Templates() {}

    /** title: push title and feed title; text: SMS, WhatsApp and push body; subject: email subject. */
    public record Rendered(String title, String text, String subject) {}

    private record T(String title, String text, String subject) {}

    private static final Map<String, T> ALL = Map.ofEntries(
        // Customers: bookings
        Map.entry("appointment_accepted", new T("Booking accepted",
            "{business} has accepted your booking for {service} on {when}. See you then: {link}", "{business} accepted your booking")),
        Map.entry("appointment_confirmed", new T("Booking confirmed",
            "You're booked with {business} on {when} for {service}. Manage it in Kerbstall: {link}", "Your booking with {business}")),
        Map.entry("appointment_reminder_24h", new T("See you tomorrow",
            "Reminder: {service} with {business} tomorrow at {time}. Need to change it? {link}", "Reminder: {service} tomorrow")),
        Map.entry("appointment_reminder_2h", new T("Coming up at {time}",
            "{service} with {business} at {time}. {address}", "Coming up at {time}")),
        Map.entry("appointment_cancelled_by_business", new T("Booking cancelled",
            "{business} had to cancel your {service} on {when}. Any payment is being refunded in full. Book another time: {link}",
            "{business} cancelled your booking")),
        Map.entry("appointment_cancelled_by_customer", new T("Booking cancelled",
            "Your {service} with {business} on {when} is cancelled. {refund}", "Booking cancelled")),
        Map.entry("appointment_rescheduled", new T("Booking moved",
            "Your {service} with {business} is now {when}. {link}", "Your booking has moved")),
        Map.entry("abandoned_booking", new T("Still want that time?",
            "You didn't finish booking {service} with {business}. Times go fast. Pick one again: {link}", "Finish your booking with {business}")),
        Map.entry("review_request", new T("How was it?",
            "How was your {service} with {business}? Leave a quick review: {link}", "How was {business}?")),
        Map.entry("rebook_reminder", new T("Time for another?",
            "It's been a while since your {service} with {business}. Book your next one: {link}", "Book your next {service}")),
        // Customers: orders
        Map.entry("order_confirmed", new T("Order {code} confirmed",
            "Thanks for your order from {business}. {items}. {collect} Track it: {link}", "Your order {code} from {business}")),
        Map.entry("order_ready", new T("Your order is ready",
            "Your order {code} from {business} is ready. {collect}", "Order {code} is ready")),
        Map.entry("order_out_for_delivery", new T("On its way",
            "Your order {code} from {business} is on its way.", "Order {code} is on its way")),
        Map.entry("order_cancelled", new T("Order cancelled",
            "Your order {code} from {business} was cancelled. Any payment is being refunded in full.", "Order {code} cancelled")),
        Map.entry("drop_published", new T("{business} just dropped a menu",
            "{title}: order by {cutoff}. {link}", "{business}: {title}")),
        Map.entry("new_message", new T("{from}", "{preview}", "New message from {from}")),
        // Businesses
        Map.entry("business_weekly_summary", new T("Your week",
            "{headline}. Open Kerbstall for the full round-up.", "Your week on Kerbstall")),
        Map.entry("business_new_booking", new T("New booking",
            "{customer} booked {service} on {when}.", "New booking: {service}")),
        Map.entry("business_booking_cancelled", new T("Booking cancelled",
            "{customer} cancelled {service} on {when}.", "Booking cancelled")),
        Map.entry("business_new_order", new T("New order {code}",
            "{customer}: {items}.", "New order {code}")),
        Map.entry("business_stock_low", new T("Running low",
            "{product} is down to {qty}. Restock it in Kerbstall.", "{product} is running low")),
        Map.entry("business_supply_low", new T("Running low",
            "You're nearly out of {supply}.", "{supply} is running low")),
        Map.entry("business_verification", new T("Verification update",
            "Your {check} check is {status}. {note}", "Your {check} check is {status}")),
        Map.entry("business_live", new T("You're live",
            "{business} is live on Kerbstall. Share your link: {link}", "{business} is live on Kerbstall")),
        Map.entry("business_payout", new T("Payout sent",
            "{amount} is on its way to your bank.", "Payout of {amount} sent")),
        // Account
        Map.entry("staff_invite", new T("You're invited",
            "{business} added you to their team on Kerbstall. Join here: {link}", "Join {business} on Kerbstall")),
        Map.entry("password_reset", new T("Reset your password",
            "Hi {name}, someone asked to reset the password for @{username} on Kerbstall. Set a new one here: {link} "
                + "The link works once, for {minutes} minutes. If it was not you, ignore this email: your password stays the same.",
            "Reset your Kerbstall password")),
        Map.entry("phone_code", new T("Your code",
            "Your Kerbstall code for {business} is {code}. It works for 15 minutes.", "Your Kerbstall code: {code}")),
        Map.entry("email_code", new T("Your code",
            "Your Kerbstall code is {code}. It works for 15 minutes.", "Your Kerbstall code: {code}")),
        Map.entry("whatsapp_reply_notice", new T("{business} replied",
            "{business} sent you a message on Kerbstall. Reply here to continue.", "{business} replied")));

    public static boolean exists(String key) { return ALL.containsKey(key); }

    public static Rendered render(String key, Map<String, ?> params) {
        T t = ALL.get(key);
        if (t == null) throw new IllegalArgumentException("Unknown template " + key);
        return new Rendered(fill(t.title(), params), fill(t.text(), params), fill(t.subject(), params));
    }

    private static final Pattern VAR = Pattern.compile("\\{([a-zA-Z]+)}");

    static String fill(String s, Map<String, ?> params) {
        Matcher m = VAR.matcher(s);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            Object v = params.get(m.group(1));
            m.appendReplacement(out, Matcher.quoteReplacement(v == null ? "" : v.toString()));
        }
        m.appendTail(out);
        // Tidy up after empty params: doubled spaces, a space before a full stop, a dangling ". ."
        return out.toString().replaceAll(" {2,}", " ").replaceAll(" \\.", ".").replaceAll("\\.\\s*\\.", ".").trim();
    }
}
