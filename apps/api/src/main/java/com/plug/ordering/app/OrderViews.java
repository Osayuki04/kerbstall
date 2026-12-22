package com.plug.ordering.app;

import com.plug.business.app.BusinessDirectory;
import com.plug.identity.app.UserService;
import com.plug.ordering.domain.FoodDrop;
import com.plug.ordering.domain.FoodDropRepository;
import com.plug.ordering.domain.FulfilmentSlot;
import com.plug.ordering.domain.FulfilmentSlotRepository;
import com.plug.ordering.domain.Order;
import com.plug.ordering.domain.OrderLine;
import com.plug.ordering.domain.OrderLineRepository;
import com.plug.shared.text.Names;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Builds what the apps show for orders (C29 status, C30 receipt, B27 board cards). */
@Component
public class OrderViews {
    public record BusinessRef(UUID id, String name, String slug, String logoUrl, String phone) {}

    public record PersonRef(UUID id, String name, String phone, String initials, boolean guest) {}

    public record LineView(UUID productId, String name, int qty, long unitPrice, List<String> addons, long total) {}

    public record DropRef(UUID id, String title, Instant orderCutoff) {}

    public record SlotRef(UUID id, Instant start, Instant end, String type) {}

    /** Where to collect: the area only until the order is paid; the full address after. */
    public record CollectFrom(String areaLabel, String address, Double lat, Double lng) {}

    public record OrderView(UUID id, long number, String code, String status, String paymentStatus, BusinessRef business,
                            PersonRef customer, String type, Map<String, Object> deliveryAddress, CollectFrom collectFrom,
                            DropRef drop, SlotRef slot, List<LineView> lines, String summary, long subtotal, long discount,
                            long deliveryFee, long total, String currency, String notes, String source, Instant createdAt,
                            Instant expiresAt, Instant paidAt, Instant readyAt, Instant completedAt, boolean cancellable) {}

    private final BusinessDirectory directory;
    private final UserService users;
    private final OrderLineRepository lines;
    private final FoodDropRepository drops;
    private final FulfilmentSlotRepository slots;

    public OrderViews(BusinessDirectory directory, UserService users, OrderLineRepository lines, FoodDropRepository drops,
                      FulfilmentSlotRepository slots) {
        this.directory = directory;
        this.users = users;
        this.lines = lines;
        this.drops = drops;
        this.slots = slots;
    }

    public OrderView one(Order o, boolean forBusiness) { return many(List.of(o), forBusiness).getFirst(); }

    public List<OrderView> many(Collection<Order> list, boolean forBusiness) {
        if (list.isEmpty()) return List.of();
        Set<UUID> ids = list.stream().map(o -> o.id).collect(Collectors.toSet());
        Map<UUID, List<OrderLine>> linesBy = lines.findByOrderIdIn(ids).stream().collect(Collectors.groupingBy(l -> l.orderId));
        Map<UUID, FoodDrop> dropBy = drops.findAllById(list.stream().map(o -> o.dropId).filter(Objects::nonNull).collect(Collectors.toSet()))
            .stream().collect(Collectors.toMap(d -> d.id, d -> d));
        Map<UUID, FulfilmentSlot> slotBy = slots.findAllById(list.stream().map(o -> o.slotId).filter(Objects::nonNull).collect(Collectors.toSet()))
            .stream().collect(Collectors.toMap(s -> s.id, s -> s));
        Set<UUID> customerIds = new HashSet<>();
        list.forEach(o -> { if (o.customerId != null) customerIds.add(o.customerId); });
        var contacts = users.contacts(customerIds);
        Instant now = Instant.now();
        List<OrderView> out = new ArrayList<>();
        for (Order o : list) {
            var b = directory.get(o.businessId);
            var c = o.customerId == null ? null : contacts.get(o.customerId);
            String name = c != null ? c.name() : o.guestName;
            PersonRef person = new PersonRef(o.customerId, name == null ? "Guest" : name,
                forBusiness ? (c != null ? c.phone() : o.guestPhone) : null, Names.initials(name), o.customerId == null);
            List<LineView> lv = linesBy.getOrDefault(o.id, List.of()).stream()
                .map(l -> new LineView(l.productId, l.name, l.qty, l.unitPrice + l.addonsPerUnit(),
                    l.addons.stream().map(a -> String.valueOf(a.get("name"))).toList(), l.lineTotal()))
                .toList();
            FoodDrop d = o.dropId == null ? null : dropBy.get(o.dropId);
            FulfilmentSlot s = o.slotId == null ? null : slotBy.get(o.slotId);
            boolean revealed = forBusiness || (o.status != Order.Status.pending_payment && o.status != Order.Status.cancelled);
            CollectFrom from = null;
            if (o.type == Order.Type.collection && o.locationId != null) {
                var loc = directory.location(o.locationId).orElse(null);
                if (loc != null) {
                    from = new CollectFrom(loc.areaLabel(), revealed ? join(loc.addressLine1(), loc.addressLine2(), loc.city(), loc.postcode()) : null,
                        revealed ? loc.lat() : null, revealed ? loc.lng() : null);
                }
            }
            boolean cancellable = !forBusiness && (o.status == Order.Status.pending_payment
                || (o.status == Order.Status.paid && (d == null || now.isBefore(d.orderCutoff))));
            out.add(new OrderView(o.id, o.number == null ? 0 : o.number, Names.orderCode(b.name(), o.number == null ? 0 : o.number),
                o.status.name(), paymentStatus(o), new BusinessRef(b.id(), b.name(), b.slug(), b.logoUrl(), b.phone()), person,
                o.type.name(), forBusiness || o.customerId != null ? o.address : null, from,
                d == null ? null : new DropRef(d.id, d.title, d.orderCutoff),
                s == null ? null : new SlotRef(s.id, s.startAt, s.endAt, s.type.name()),
                lv, summary(lv), o.subtotal, o.discount, o.deliveryFee, o.total, o.currency, o.notes, o.source.name(),
                o.createdAt, o.expiresAt, o.paidAt, o.readyAt, o.completedAt, cancellable));
        }
        return out;
    }

    /** "2 × Jollof rice & chicken · extra chicken" */
    static String summary(List<LineView> lines) {
        return lines.stream().map(l -> l.qty() + " × " + l.name() + (l.addons().isEmpty() ? "" : " · " + String.join(", ", l.addons())))
            .collect(Collectors.joining(" · "));
    }

    static String paymentStatus(Order o) {
        return switch (o.status) {
            case pending_payment -> "awaiting_payment";
            case cancelled -> o.paidAt == null ? "not_paid" : "refunded";
            case refunded -> "refunded";
            default -> o.paidAt != null ? "paid" : o.payInPerson ? "pay_on_collection" : "paid";
        };
    }

    private static String join(String... parts) {
        return java.util.Arrays.stream(parts).filter(p -> p != null && !p.isBlank()).collect(Collectors.joining(", "));
    }
}
