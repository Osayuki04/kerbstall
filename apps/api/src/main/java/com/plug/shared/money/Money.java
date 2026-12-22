package com.plug.shared.money;

import io.swagger.v3.oas.annotations.media.Schema;

/** Money in integer minor units (pence, kobo, pesewas). Never a float. */
@Schema(description = "Amount in minor units (pence, kobo, pesewas) with an ISO 4217 currency")
public record Money(long amount, String currency) {
    public Money {
        if (currency == null || currency.length() != 3) throw new IllegalArgumentException("currency must be ISO 4217");
    }
    public static Money of(long amount, String currency) { return new Money(amount, currency); }
    public static Money zero(String currency) { return new Money(0, currency); }
    public Money plus(long minor) { return new Money(Math.addExact(amount, minor), currency); }
    public Money plus(Money other) { check(other); return plus(other.amount); }
    public Money minus(Money other) { check(other); return new Money(Math.subtractExact(amount, other.amount), currency); }
    public Money times(int qty) { return new Money(Math.multiplyExact(amount, qty), currency); }
    /** Percentage of this amount, rounded half up, in basis points (100 bps = 1%). */
    public Money percentBps(long bps) { return new Money(Math.floorDiv(amount * bps + 5_000, 10_000), currency); }
    /** "£12.50", "₦9,000", "GH₵150": whole amounts drop the pence. */
    public String display() {
        String symbol = switch (currency) {
            case "GBP" -> "£";
            case "NGN" -> "₦";
            case "GHS" -> "GH₵";
            default -> currency + " ";
        };
        long whole = Math.abs(amount) / 100;
        long minor = Math.abs(amount) % 100;
        String w = String.format(java.util.Locale.UK, "%,d", whole);
        return (amount < 0 ? "-" : "") + symbol + w + (minor == 0 ? "" : String.format(".%02d", minor));
    }

    public static String display(long amount, String currency) { return new Money(amount, currency).display(); }

    private void check(Money o) {
        if (!currency.equals(o.currency)) throw new IllegalArgumentException("currency mismatch " + currency + " vs " + o.currency);
    }
}
