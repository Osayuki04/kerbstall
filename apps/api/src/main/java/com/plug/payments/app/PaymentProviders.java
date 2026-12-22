package com.plug.payments.app;

import com.plug.shared.money.Country;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Picks the provider from the business's country (and its choice of Paystack or Flutterwave in NG and GH). */
@Component
public class PaymentProviders {
    private final Map<String, PaymentProvider> byName;

    public PaymentProviders(List<PaymentProvider> providers) {
        this.byName = providers.stream().collect(Collectors.toMap(PaymentProvider::name, Function.identity()));
    }

    public PaymentProvider get(String name) {
        PaymentProvider p = byName.get(name);
        if (p == null) throw new IllegalArgumentException("Unknown payment provider " + name);
        return p;
    }

    public PaymentProvider forCountry(String country, String preferred) {
        Country c = Country.of(country);
        if (c == Country.GB) return get("stripe");
        if (preferred != null && (preferred.equals("paystack") || preferred.equals("flutterwave"))) return get(preferred);
        return get(c.defaultPaymentProvider);
    }

    public static List<String> allowedFor(String country) {
        return Country.of(country) == Country.GB ? List.of("stripe") : List.of("paystack", "flutterwave");
    }
}
