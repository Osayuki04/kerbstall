import { useMutation, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { MapPin, ShoppingBag, Tag } from "lucide-react-native";
import { ApiError, locatePostcode, money } from "@plug/api-client";
import { Button, Divider, Empty, Field, Header, Photo, Screen, Segmented, Stepper, SumRow, T, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { pay, returnUrl } from "@/lib/pay";
import { pickDrop } from "@/lib/shop";
import { useStripeSafe } from "@/lib/useStripeSafe";
import { basketCount, basketSubtotal, useBasket } from "@/stores/basket";

type Way = "collection" | "delivery";

/** C28 Basket and checkout: what you're getting, collection or delivery, a time, a code, then pay. */
export default function Basket() {
  const basket = useBasket();
  const stripe = useStripeSafe();
  const profile = useQuery({
    queryKey: ["business", basket.businessSlug],
    queryFn: () => unwrap(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: basket.businessSlug } } })),
    enabled: !!basket.businessSlug,
  });
  const p = profile.data;
  const drop = basket.dropId ? pickDrop(p, basket.dropId) : undefined;
  const [way, setWay] = useState<Way>("collection");
  const [slotId, setSlotId] = useState<string>();
  const [line1, setLine1] = useState("");
  const [postcode, setPostcode] = useState("");
  const [code, setCode] = useState("");
  const [notes, setNotes] = useState("");
  const [payInPerson, setPayInPerson] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subtotal = basketSubtotal(basket.lines);
  const scope = drop ? "food" : "products";
  const discount = useMutation({
    mutationFn: (c: string) => unwrap(api.POST("/v1/businesses/{businessId}/discount-codes/check", { params: { path: { businessId: basket.businessId! } }, body: { code: c, subtotal, scope } })),
  });
  const applied = discount.data;
  const off = applied?.discount ?? 0;
  const deliveryFee = way === "delivery" ? (drop?.deliveryFee ?? 0) : 0;
  const total = Math.max(0, subtotal - off) + deliveryFee;
  const slots = (drop?.slots ?? []).filter((s) => (s.type ?? "collection") === way);

  const place = useMutation({
    mutationFn: async () => {
      setError(null);
      let address: Record<string, unknown> | undefined;
      if (way === "delivery") {
        const where = await locatePostcode(postcode);
        if (!where) throw new Error("We could not find that postcode.");
        address = { line1: line1.trim(), postcode: where.postcode, lat: where.lat, lng: where.lng };
      }
      const r = await unwrap(
        api.POST("/v1/orders", {
          body: {
            businessId: basket.businessId!,
            dropId: basket.dropId ?? undefined,
            type: way,
            slotId,
            address: address as never,
            lines: basket.lines.map((l) => ({ productId: l.productId, variantId: l.variantId, addonIds: l.addonIds.length ? l.addonIds : undefined, qty: l.qty })),
            discountCode: applied?.code,
            notes: notes.trim() || undefined,
            payInPerson,
            source: "marketplace",
            returnUrl: returnUrl(),
          },
        }),
      );
      const id = r.order!.id!;
      // The order holds the stock now (for 15 minutes if unpaid), so the basket has done its job.
      basket.clear();
      if (r.payment) await pay(r.payment, stripe);
      return id;
    },
    onSuccess: (id) => router.replace({ pathname: "/(customer)/order/[id]", params: { id } }),
    onError: (e) => {
      if (e instanceof ApiError && (e.code === "slot-full" || e.code === "slot-required")) setSlotId(undefined);
      setError(e instanceof Error ? e.message : "Your order did not go through.");
    },
  });

  if (!basket.lines.length) {
    return (
      <Screen>
        <Header title="Your order" />
        <Empty icon={ShoppingBag} title="Your basket is empty" body="Add something from a menu to order it." action={<Button title="Find food near you" small onPress={() => router.replace("/(customer)/food")} />} />
      </Screen>
    );
  }

  const needsSlot = slots.length > 0 && !slotId;
  const needsAddress = way === "delivery" && (!line1.trim() || !postcode.trim());
  const day = slots[0]?.start ? new Date(slots[0].start).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Europe/London" }) : null;
  const label = payInPerson ? "Place order" : `Pay ${money(total, basket.currency)}`;

  return (
    <Screen bottom={<Button testID="pay" title={label} loading={place.isPending} disabled={needsSlot || needsAddress || (drop ? !drop.takingOrders : false)} onPress={() => place.mutate()} />}>
      <Header title="Your order" />
      <T v="small" tone="ink2">{basket.businessName}</T>
      <View style={{ gap: 12 }}>
        {basket.lines.map((l) => (
          <View key={l.key} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <Photo uri={l.photo} height={52} radius={10} style={{ width: 52 }} />
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">{l.name}</T>
              {l.extras && <T v="small" tone="ink2">{l.extras}</T>}
              <T v="small" tone="ink2">{money(l.unitPrice * l.qty, basket.currency)}</T>
            </View>
            <Stepper label={`${l.name} quantity`} value={l.qty} min={0} max={l.max ?? 99} onChange={(n) => basket.setQty(l.key, n)} />
          </View>
        ))}
      </View>

      {drop?.deliveryEnabled && (
        <Segmented options={[{ key: "collection", label: "Collection" }, { key: "delivery", label: "Delivery" }]} value={way} onChange={(w) => { setWay(w); setSlotId(undefined); }} />
      )}

      {slots.length > 0 && (
        <View style={{ gap: 8 }}>
          <T v="small" tone="ink2">{way === "collection" ? "Collection" : "Delivery"} time{day ? ` · ${day}` : ""}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {slots.map((s) => {
              const on = s.id === slotId;
              const t = new Date(s.start!).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", timeZone: "Europe/London" });
              return (
                <Pressable
                  key={s.id}
                  testID="order-slot"
                  disabled={s.full}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: s.full }}
                  accessibilityLabel={s.full ? `${t}, full` : t}
                  onPress={() => setSlotId(s.id)}
                  style={{ width: "23%", height: 44, borderRadius: 10, borderWidth: 1, borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : colors.white, alignItems: "center", justifyContent: "center" }}
                >
                  <T v="small" tone={on ? "white" : s.full ? "ink3" : "ink"} style={s.full ? { textDecorationLine: "line-through" } : undefined}>{s.full ? "Full" : t}</T>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {way === "collection" ? (
        <View style={{ flexDirection: "row", gap: 12, paddingVertical: 4 }}>
          <MapPin size={20} color={colors.ink} strokeWidth={1.75} />
          <View style={{ flex: 1 }}>
            <T>{[p?.place?.area, p?.place?.city, p?.place?.postcode].filter(Boolean).join(", ") || basket.businessName}</T>
            <T v="small" tone="ink2">Exact address sent after you pay</T>
          </View>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Field label="Address" value={line1} onChangeText={setLine1} autoComplete="street-address" placeholder="House number and street" />
          <Field label="Postcode" value={postcode} onChangeText={(v) => setPostcode(v.toUpperCase())} autoCapitalize="characters" autoComplete="postal-code" />
          {drop?.deliveryRadiusKm ? <T v="caption" tone="ink3">Delivers within {drop.deliveryRadiusKm} km.</T> : null}
        </View>
      )}

      <Divider />
      {applied ? (
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Tag size={20} color={colors.ink} strokeWidth={1.75} />
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">Code {applied.code} applied</T>
            {applied.label && <T v="small" tone="ink2">{applied.label}</T>}
          </View>
          <Pressable accessibilityRole="button" onPress={() => { discount.reset(); setCode(""); }} hitSlop={8}><T v="small" tone="accent">Remove</T></Pressable>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
          <View style={{ flex: 1 }}>
            <Field placeholder="Add a code" value={code} onChangeText={(v) => { setCode(v.toUpperCase()); discount.reset(); }} autoCapitalize="characters" error={discount.error instanceof Error ? discount.error.message : null} />
          </View>
          <Button title="Apply" kind="secondary" disabled={!code.trim()} loading={discount.isPending} onPress={() => discount.mutate(code.trim())} style={{ height: 52 }} />
        </View>
      )}

      <View>
        <SumRow label={`Subtotal (${basketCount(basket.lines)})`} value={money(subtotal, basket.currency)} />
        {off > 0 && <SumRow label="Discount" value={`-${money(off, basket.currency)}`} />}
        {deliveryFee > 0 && <SumRow label="Delivery" value={money(deliveryFee, basket.currency)} />}
        <Divider space={6} />
        <SumRow strong label="Total" value={money(total, basket.currency)} />
      </View>
      {p?.policies?.cashAccepted && <Toggle label="Pay in person" sub="Pay when you collect" value={payInPerson} onChange={setPayInPerson} />}
      <Field label="Note for the cook (optional)" value={notes} onChangeText={setNotes} multiline maxLength={300} placeholder="Allergies, ring the bell, no onions" style={{ minHeight: 80, textAlignVertical: "top", paddingTop: 14 }} />
      {error && <T v="small" tone="danger" accessibilityRole="alert">{error}</T>}
    </Screen>
  );
}
