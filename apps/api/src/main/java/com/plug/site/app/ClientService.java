package com.plug.site.app;

import com.plug.booking.app.BookingQueries;
import com.plug.booking.app.BookingViews;
import com.plug.business.app.BusinessDirectory;
import com.plug.identity.app.UserService;
import com.plug.messaging.app.Formats;
import com.plug.ordering.app.OrderQueries;
import com.plug.ordering.app.OrderViews;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import com.plug.shared.gdpr.PersonalDataContributor;
import com.plug.shared.money.Money;
import com.plug.shared.text.Names;
import com.plug.shared.text.Phones;
import com.plug.site.domain.Client;
import com.plug.site.domain.ClientRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** The client book (B15, B34): everyone who has booked or ordered, plus clients the business adds by hand. */
@Service
public class ClientService implements PersonalDataContributor {
    public static final int REGULAR_VISITS = 3;
    public static final Duration LAPSED_AFTER = Duration.ofDays(56);
    public static final Duration NEW_FOR = Duration.ofDays(60);
    public static final List<String> FILTERS = List.of("all", "regulars", "new", "lapsed");
    private static final DateTimeFormatter DAY_MONTH = DateTimeFormatter.ofPattern("d MMM", Locale.UK);
    private static final DateTimeFormatter WEEKDAY = DateTimeFormatter.ofPattern("EEE d MMM", Locale.UK);
    private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("MMMM", Locale.UK);
    private static final DateTimeFormatter MONTH_YEAR = DateTimeFormatter.ofPattern("MMMM yyyy", Locale.UK);

    public record ClientRow(UUID id, UUID customerId, String name, String initials, String phone, int visits, long spend,
                            String spendLabel, String subtitle, List<String> tags, Instant lastVisit, Instant nextVisit) {}

    public record ClientList(int total, Map<String, Integer> counts, List<ClientRow> clients) {}

    public record HistoryItem(String type, UUID id, String title, String when, String status, long amount, String amountLabel, Instant at) {}

    public record ClientProfile(UUID id, UUID customerId, String name, String initials, String phone, String email, String since,
                                List<String> tags, List<String> autoTags, List<String> customTags, int visits, long spend, String spendLabel,
                                int noShows, String notes, List<HistoryItem> history, boolean canMessage, boolean canEditContact,
                                Instant nextVisit) {}

    public record NewClient(String name, String phone, String email, String notes) {}

    public record ClientUpdate(String name, String phone, String email, String notes, List<String> tags) {}

    private record Stats(int visits, int noShows, long spend, Instant last, Instant next) {
        static final Stats NONE = new Stats(0, 0, 0, null, null);

        Stats plus(Stats o) {
            return new Stats(visits + o.visits, noShows + o.noShows, spend + o.spend, max(last, o.last), min(next, o.next));
        }

        private static Instant max(Instant a, Instant b) { return a == null ? b : b == null ? a : a.isAfter(b) ? a : b; }

        private static Instant min(Instant a, Instant b) { return a == null ? b : b == null ? a : a.isBefore(b) ? a : b; }
    }

    private final ClientRepository clients;
    private final BusinessDirectory directory;
    private final BookingQueries bookings;
    private final OrderQueries orders;
    private final UserService users;
    private final JdbcClient jdbc;
    private final Clock clock;

    public ClientService(ClientRepository clients, BusinessDirectory directory, BookingQueries bookings, OrderQueries orders,
                         UserService users, JdbcClient jdbc, Clock clock) {
        this.clients = clients;
        this.directory = directory;
        this.bookings = bookings;
        this.orders = orders;
        this.users = users;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    // ---- keeping the book up to date ----

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.AppointmentConfirmed e) {
        bookings.attribution(e.appointmentId()).ifPresent(a -> record(a.businessId(), a.customerId(), a.guestName(), a.guestPhone(), Client.Source.booking));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.OrderPaid e) {
        orders.attribution(e.orderId()).ifPresent(a -> record(a.businessId(), a.customerId(), a.guestName(), a.guestPhone(), Client.Source.order));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.OrderCompleted e) {
        orders.attribution(e.orderId()).ifPresent(a -> record(a.businessId(), a.customerId(), a.guestName(), a.guestPhone(), Client.Source.order));
    }

    /** Finds the client by account, then by phone (a walk-in who later joined), else adds them. */
    void record(UUID businessId, UUID customerId, String guestName, String guestPhone, Client.Source source) {
        try {
            if (customerId != null) {
                if (clients.findByBusinessIdAndCustomerId(businessId, customerId).isPresent()) return;
                var contact = users.contact(customerId).orElse(null);
                if (contact == null) return;
                Optional<Client> byPhone = contact.phone() == null ? Optional.empty() : clients.findByBusinessIdAndPhone(businessId, contact.phone());
                if (byPhone.isPresent() && byPhone.get().customerId == null) {
                    byPhone.get().customerId = customerId;
                    clients.saveAndFlush(byPhone.get());
                    return;
                }
                Client c = new Client();
                c.businessId = businessId;
                c.customerId = customerId;
                c.name = contact.name() == null || contact.name().isBlank() ? "Client" : contact.name();
                c.phone = byPhone.isPresent() ? null : contact.phone();
                c.email = contact.email();
                c.source = source;
                clients.saveAndFlush(c);
            } else if (guestPhone != null) {
                if (clients.findByBusinessIdAndPhone(businessId, guestPhone).isPresent()) return;
                Client c = new Client();
                c.businessId = businessId;
                c.name = guestName == null || guestName.isBlank() ? "Client" : guestName.strip();
                c.phone = guestPhone;
                c.source = source;
                clients.saveAndFlush(c);
            }
        } catch (DataIntegrityViolationException raced) {
            // Another event added the same client a moment ago.
        }
    }

    // ---- B15 list ----

    private Map<String, Stats> statsByKey(UUID businessId) { return statsByKey(businessId, null); }

    private Map<String, Stats> statsByKey(UUID businessId, UUID locationId) {
        Map<String, Stats> out = new HashMap<>();
        for (var a : bookings.clientActivity(businessId, locationId)) {
            String key = a.customerId() != null ? "u:" + a.customerId() : "p:" + a.guestPhone();
            out.merge(key, new Stats(a.visits(), a.noShows(), a.spend(), a.lastVisit(), a.nextVisit()), Stats::plus);
        }
        for (var a : orders.clientActivity(businessId, locationId)) {
            String key = a.customerId() != null ? "u:" + a.customerId() : "p:" + a.guestPhone();
            out.merge(key, new Stats(a.orders(), 0, a.spend(), a.lastOrder(), null), Stats::plus);
        }
        return out;
    }

    private static Stats statsFor(Client c, Map<String, Stats> byKey) {
        Stats s = Stats.NONE;
        if (c.customerId != null) s = s.plus(byKey.getOrDefault("u:" + c.customerId, Stats.NONE));
        if (c.phone != null) s = s.plus(byKey.getOrDefault("p:" + c.phone, Stats.NONE));
        return s;
    }

    @Transactional(readOnly = true)
    public ClientList list(UUID businessId, String filter, String query) { return list(businessId, filter, query, null); }

    /** @param locationId when client lists are kept per location: only clients seen there (and ones added by hand). */
    @Transactional(readOnly = true)
    public ClientList list(UUID businessId, String filter, String query, UUID locationId) {
        String f = filter == null ? "all" : filter;
        if (!FILTERS.contains(f)) throw ApiException.badRequest("bad-filter", "Use all, regulars, new or lapsed");
        var b = directory.get(businessId);
        Map<String, Stats> byKey = statsByKey(businessId, locationId);
        Instant now = clock.instant();
        String q = query == null || query.isBlank() ? null : query.strip().toLowerCase(Locale.ROOT);
        String qDigits = q == null ? "" : q.replaceAll("\\D", "");
        Map<String, Integer> counts = new HashMap<>();
        FILTERS.forEach(x -> counts.put(x, 0));
        List<Object[]> rows = new ArrayList<>();
        for (Client c : clients.findByBusinessId(businessId)) {
            Stats s = statsFor(c, byKey);
            if (locationId != null && c.source != Client.Source.manual && s.visits() == 0 && s.next() == null && s.noShows() == 0) continue;
            List<String> matches = new ArrayList<>();
            matches.add("all");
            if (s.visits() >= REGULAR_VISITS) matches.add("regulars");
            if (isNew(c, s, now)) matches.add("new");
            if (isLapsed(s, now)) matches.add("lapsed");
            matches.forEach(m -> counts.merge(m, 1, Integer::sum));
            if (!matches.contains(f)) continue;
            if (q != null && !c.name.toLowerCase(Locale.ROOT).contains(q)
                && (qDigits.length() < 4 || c.phone == null || !c.phone.replaceAll("\\D", "").contains(qDigits.replaceFirst("^0", "")))) continue;
            rows.add(new Object[] {c, s});
        }
        Comparator<Object[]> order = Comparator
            .comparing((Object[] r) -> ((Stats) r[1]).next() == null ? 1 : 0)
            .thenComparing(r -> Optional.ofNullable(((Stats) r[1]).next()).orElse(Instant.MAX))
            .thenComparing(r -> lastActivity((Client) r[0], (Stats) r[1]), Comparator.reverseOrder());
        List<ClientRow> out = rows.stream().sorted(order).limit(1000).map(r -> row(b, (Client) r[0], (Stats) r[1], now)).toList();
        return new ClientList(counts.get("all"), counts, out);
    }

    private static Instant lastActivity(Client c, Stats s) {
        return s.last() != null && (c.createdAt == null || s.last().isAfter(c.createdAt)) ? s.last() : Objects.requireNonNullElse(c.createdAt, Instant.EPOCH);
    }

    private static boolean isNew(Client c, Stats s, Instant now) {
        return s.visits() <= 1 && c.createdAt != null && c.createdAt.isAfter(now.minus(NEW_FOR));
    }

    private static boolean isLapsed(Stats s, Instant now) {
        return s.visits() >= 1 && s.next() == null && s.last() != null && s.last().isBefore(now.minus(LAPSED_AFTER));
    }

    private ClientRow row(BusinessDirectory.BusinessInfo b, Client c, Stats s, Instant now) {
        return new ClientRow(c.id, c.customerId, c.name, Names.initials(c.name), Phones.display(c.phone, b.country()), s.visits(), s.spend(),
            Money.display(s.spend(), b.currency()), subtitle(b, s, now), autoTags(s, c, now), s.last(), s.next());
    }

    private String subtitle(BusinessDirectory.BusinessInfo b, Stats s, Instant now) {
        if (s.visits() == 0 && s.next() == null) return "New client";
        boolean food = "food".equals(b.type()) || "products".equals(b.type());
        String noun = food ? (s.visits() == 1 ? "order" : "orders") : (s.visits() == 1 ? "visit" : "visits");
        String head = s.visits() + " " + noun;
        ZoneId zone = b.zone();
        if (s.next() != null) return head + " · Next: " + nextLabel(s.next(), zone, now);
        if (s.last() != null) return head + " · Last: " + DAY_MONTH.format(s.last().atZone(zone));
        return head;
    }

    static String nextLabel(Instant next, ZoneId zone, Instant now) {
        LocalDate today = now.atZone(zone).toLocalDate();
        LocalDate day = next.atZone(zone).toLocalDate();
        if (day.equals(today)) return "today " + Formats.time(next, zone);
        if (day.equals(today.plusDays(1))) return "tomorrow " + Formats.time(next, zone);
        return WEEKDAY.format(next.atZone(zone));
    }

    private static List<String> autoTags(Stats s, Client c, Instant now) {
        List<String> tags = new ArrayList<>();
        if (s.visits() >= REGULAR_VISITS) tags.add("Regular");
        if (s.visits() >= 2 && s.noShows() == 0) tags.add("Reliable");
        if (s.noShows() >= 2) tags.add("Missed visits");
        if (isNew(c, s, now)) tags.add("New");
        if (isLapsed(s, now)) tags.add("Not seen lately");
        return tags;
    }

    // ---- B34 profile ----

    private Client owned(UUID businessId, UUID clientId) {
        return clients.findByIdAndBusinessId(clientId, businessId).orElseThrow(() -> ApiException.notFound("Client"));
    }

    @Transactional(readOnly = true)
    public ClientProfile profile(UUID businessId, UUID clientId) {
        var b = directory.get(businessId);
        Client c = owned(businessId, clientId);
        Stats s = statsFor(c, statsByKey(businessId));
        Instant now = clock.instant();
        List<HistoryItem> history = new ArrayList<>();
        List<BookingViews.BookingView> bs = new ArrayList<>();
        List<OrderViews.OrderView> os = new ArrayList<>();
        if (c.customerId != null) {
            bs.addAll(bookings.history(businessId, c.customerId));
            os.addAll(orders.clientOrders(businessId, c.customerId));
        }
        if (c.phone != null) {
            bs.addAll(bookings.historyForPhone(businessId, c.phone));
            os.addAll(orders.historyForPhone(businessId, c.phone));
        }
        ZoneId zone = b.zone();
        for (var v : bs) {
            history.add(new HistoryItem("appointment", v.id(), v.service() == null ? "Appointment" : v.service().name(),
                WEEKDAY.format(v.start().atZone(zone)), bookingStatus(v, now), v.total(), Money.display(v.total(), v.currency()), v.start()));
        }
        for (var o : os) {
            if ("pending_payment".equals(o.status())) continue;
            history.add(new HistoryItem("order", o.id(), o.summary() == null ? "Order " + o.code() : o.summary(),
                WEEKDAY.format(o.createdAt().atZone(zone)), orderStatus(o.status()), o.total(), Money.display(o.total(), o.currency()), o.createdAt()));
        }
        history.sort(Comparator.comparing(HistoryItem::at).reversed());
        List<HistoryItem> unique = history.stream().filter(new java.util.function.Predicate<HistoryItem>() {
            final java.util.Set<UUID> seen = new java.util.HashSet<>();
            @Override public boolean test(HistoryItem h) { return seen.add(h.id()); }
        }).toList();
        List<String> auto = autoTags(s, c, now);
        LinkedHashSet<String> all = new LinkedHashSet<>(auto);
        all.addAll(c.tags);
        return new ClientProfile(c.id, c.customerId, c.name, Names.initials(c.name), Phones.display(c.phone == null && c.customerId != null
                ? users.contact(c.customerId).map(UserService.UserContact::phone).orElse(null) : c.phone, b.country()),
            c.email, since(c.createdAt, zone, now), List.copyOf(all), auto, c.tags, s.visits(), s.spend(), Money.display(s.spend(), b.currency()),
            s.noShows(), c.notes, unique, c.customerId != null || c.phone != null, c.customerId == null, s.next());
    }

    private static String since(Instant created, ZoneId zone, Instant now) {
        if (created == null) return null;
        var d = created.atZone(zone);
        return "Client since " + (d.getYear() == now.atZone(zone).getYear() ? MONTH.format(d) : MONTH_YEAR.format(d));
    }

    private static String bookingStatus(BookingViews.BookingView v, Instant now) {
        return switch (v.status()) {
            case "completed" -> v.balanceDue() > 0 ? "unpaid" : "paid";
            case "confirmed" -> v.start().isAfter(now) ? "upcoming" : "awaiting check-out";
            case "no_show" -> "no-show";
            case "cancelled" -> "cancelled";
            case "pending_payment", "held" -> "awaiting payment";
            default -> v.status();
        };
    }

    private static String orderStatus(String status) {
        return switch (status) {
            case "paid", "preparing", "ready", "out_for_delivery", "completed" -> "paid";
            case "refunded" -> "refunded";
            case "cancelled" -> "cancelled";
            default -> status;
        };
    }

    @Transactional
    public ClientProfile create(UUID businessId, NewClient in) {
        var b = directory.get(businessId);
        if (in.name() == null || in.name().isBlank() || in.name().strip().length() > 80) throw ApiException.badRequest("name-required", "Add the client's name");
        String phone = in.phone() == null || in.phone().isBlank() ? null : Phones.normalise(in.phone(), b.country());
        if (in.phone() != null && !in.phone().isBlank() && phone == null) throw ApiException.badRequest("bad-phone", "Check the phone number");
        if (phone != null) {
            clients.findByBusinessIdAndPhone(businessId, phone).ifPresent(x -> {
                throw ApiException.conflict("client-exists", x.name + " already has this number");
            });
            // Someone with the app already: link to their account so bookings line up.
            Optional<UUID> account = users.findByPhone(phone);
            if (account.isPresent() && clients.findByBusinessIdAndCustomerId(businessId, account.get()).isPresent()) {
                throw ApiException.conflict("client-exists", "This number belongs to a client you already have");
            }
        }
        Client c = new Client();
        c.businessId = businessId;
        c.name = in.name().strip();
        c.phone = phone;
        c.email = blankToNull(in.email());
        c.notes = blankToNull(in.notes());
        c.source = Client.Source.manual;
        clients.saveAndFlush(c);
        return profile(businessId, c.id);
    }

    @Transactional
    public ClientProfile update(UUID businessId, UUID clientId, ClientUpdate in) {
        var b = directory.get(businessId);
        Client c = owned(businessId, clientId);
        boolean editableContact = c.customerId == null;
        if (in.name() != null) {
            if (!editableContact) throw ApiException.unprocessable("app-client", "This client manages their own name in the app");
            if (in.name().isBlank() || in.name().strip().length() > 80) throw ApiException.badRequest("name-required", "Add the client's name");
            c.name = in.name().strip();
        }
        if (in.phone() != null) {
            if (!editableContact) throw ApiException.unprocessable("app-client", "This client manages their own number in the app");
            String phone = Phones.normalise(in.phone(), b.country());
            if (phone == null) throw ApiException.badRequest("bad-phone", "Check the phone number");
            clients.findByBusinessIdAndPhone(businessId, phone).filter(x -> !x.id.equals(c.id)).ifPresent(x -> {
                throw ApiException.conflict("client-exists", x.name + " already has this number");
            });
            c.phone = phone;
        }
        if (in.email() != null && editableContact) c.email = blankToNull(in.email());
        if (in.notes() != null) {
            if (in.notes().length() > 2000) throw ApiException.badRequest("notes-too-long", "Keep notes under 2,000 characters");
            c.notes = blankToNull(in.notes());
        }
        if (in.tags() != null) {
            List<String> tags = in.tags().stream().map(String::strip).filter(t -> !t.isEmpty()).distinct().toList();
            if (tags.size() > 10 || tags.stream().anyMatch(t -> t.length() > 24)) throw ApiException.badRequest("bad-tags", "Up to 10 short tags");
            c.tags = new ArrayList<>(tags);
        }
        clients.saveAndFlush(c);
        return profile(businessId, c.id);
    }

    /** Only clients the business typed in can be removed; app customers stay while they have history. */
    @Transactional
    public void delete(UUID businessId, UUID clientId) {
        Client c = owned(businessId, clientId);
        if (c.source != Client.Source.manual || c.customerId != null) {
            throw ApiException.unprocessable("has-history", "Clients who booked or ordered stay in your records");
        }
        clients.delete(c);
    }

    /** For other screens (e.g. B14 add booking): find a client by phone to prefill name. */
    @Transactional(readOnly = true)
    public Optional<ClientRow> findByPhone(UUID businessId, String raw) {
        var b = directory.get(businessId);
        String phone = Phones.normalise(raw, b.country());
        if (phone == null) return Optional.empty();
        Map<String, Stats> byKey = statsByKey(businessId);
        return clients.findByBusinessIdAndPhone(businessId, phone).map(c -> row(b, c, statsFor(c, byKey), clock.instant()));
    }

    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.strip(); }

    // ---- GDPR ----

    @Override public String section() { return "client_records"; }

    @Override
    public Object export(UUID userId) {
        return jdbc.sql("""
            SELECT c.business_id, c.name, c.phone, c.email, c.notes, array_to_string(c.tags, ', ') AS tags, c.created_at
            FROM client c WHERE c.customer_id = :u""").param("u", userId).query().listOfRows();
    }

    @Override
    @Transactional
    public void erase(UUID userId) {
        jdbc.sql("DELETE FROM client WHERE customer_id = :u").param("u", userId).update();
    }
}
