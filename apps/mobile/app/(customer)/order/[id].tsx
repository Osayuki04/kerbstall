import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, Linking, Platform, View } from "react-native";
import { Check, MoreHorizontal } from "lucide-react-native";
import { money, time, when } from "@plug/api-client";
import { Async, Button, Card, Header, IconButton, ListSkeleton, Note, Photo, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { pay, returnUrl } from "@/lib/pay";
import { useStripeSafe } from "@/lib/useStripeSafe";

type Order = NonNullable<Awaited<ReturnType<typeof fetchOrder>>>;
const fetchOrder = (id: string) => unwrap(api.GET("/v1/orders/{id}", { params: { path: { id } } }));
const ACTIVE = ["pending_payment", "paid", "preparing", "ready", "out_for_delivery"];

/** C29 Order status: when and where, a step-by-step tracker, and message, directions and receipt. Polls while live. */
export default function OrderStatus() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const stripe = useStripeSafe();
  const q = useQuery({
    queryKey: ["order", id],
    queryFn: () => fetchOrder(id),
    refetchInterval: (x) => (x.state.data?.status === "pending_payment" ? 3000 : ACTIVE.includes(x.state.data?.status ?? "") ? 20_000 : false),
  });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["order", id] }); void qc.invalidateQueries({ queryKey: ["my-orders"] }); };
  const payAgain = useMutation({
    mutationFn: async () => pay(await unwrap(api.POST("/v1/orders/{id}/pay", { params: { path: { id } }, body: { returnUrl: returnUrl() } })), stripe),
    onSuccess: refresh,
    onError: (e) => Alert.alert("Payment not started", e instanceof Error ? e.message : undefined),
  });
  const cancel = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/orders/{id}/cancel", { params: { path: { id } } })),
    onSuccess: refresh,
    onError: (e) => Alert.alert("Could not cancel", e instanceof Error ? e.message : undefined),
  });
  const message = useMutation({
    mutationFn: (businessId: string) => unwrap(api.POST("/v1/conversations", { body: { businessId } })),
    onSuccess: (c) => router.push({ pathname: "/chat/[id]", params: { id: c.id!, title: c.business?.name ?? "" } }),
  });

  const more = (o: Order) =>
    Alert.alert(`Order ${o.code ?? ""}`, undefined, [
      { text: "Receipt", onPress: () => router.push({ pathname: "/(customer)/order/receipt", params: { id } }) },
      ...(o.cancellable ? [{ text: "Cancel order", style: "destructive" as const, onPress: () => Alert.alert("Cancel this order?", o.status === "paid" ? "You get a full refund." : undefined, [{ text: "Keep it", style: "cancel" }, { text: "Cancel order", style: "destructive", onPress: () => cancel.mutate() }]) }] : []),
      { text: "Close", style: "cancel" },
    ]);

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <Async q={q} skeleton={<><Header title="Order" /><ListSkeleton rows={4} /></>}>
        {(o) => {
          const delivery = o.type === "delivery";
          const at = o.slot?.start ?? o.readyAt;
          const cancelled = o.status === "cancelled" || o.status === "refunded";
          return (
            <>
              <Header title={`Order ${o.code ?? ""}`} right={<MoreButton onPress={() => more(o)} />} />
              <View style={{ backgroundColor: cancelled ? colors.surface : colors.inverse, borderRadius: 16, padding: 18, gap: 4 }}>
                <T v="small" tone={cancelled ? "ink2" : "white"}>{headline(o)}</T>
                {at && !cancelled && <T v="display" tone="white" testID="order-time">{time(at)}</T>}
                <T v="small" tone={cancelled ? "ink2" : "white"} style={{ opacity: cancelled ? 1 : 0.8 }}>
                  {o.business?.name}{at ? ` · ${new Date(at).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Europe/London" })}` : ""}
                </T>
              </View>

              {o.status === "pending_payment" && (
                <>
                  <Note>Pay {o.expiresAt ? `by ${time(o.expiresAt)} ` : ""}to keep your food. After that it goes back on the menu.</Note>
                  <Button testID="pay-again" title={`Pay ${money(o.total, o.currency)}`} loading={payAgain.isPending} onPress={() => payAgain.mutate()} />
                </>
              )}

              {!cancelled && <Tracker o={o} />}
              {cancelled && <T tone="ink2">{o.status === "refunded" ? `Refunded ${money(o.total, o.currency)}. It can take 3 to 5 working days to reach you.` : "This order was cancelled. Nothing was taken."}</T>}

              {!cancelled && (
                <Card>
                  <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                    <Photo uri={o.business?.logoUrl} height={52} radius={10} style={{ width: 52 }} />
                    <View style={{ flex: 1 }}>
                      {delivery ? (
                        <T v="bodyStrong">Delivering to {String((o.deliveryAddress as Record<string, unknown> | undefined)?.line1 ?? "your address")}</T>
                      ) : (
                        <T v="bodyStrong">{o.collectFrom?.address ?? o.collectFrom?.areaLabel ?? o.business?.name}</T>
                      )}
                      <T v="small" tone="ink2">
                        {delivery ? "They will text when it is on the way" : o.collectFrom?.address ? (o.notes ? `Your note: ${o.notes}` : "Show your order number when you collect") : "Exact address once paid"}
                      </T>
                    </View>
                  </View>
                  <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
                    <Button title="Message" kind="secondary" small style={{ flex: 1 }} loading={message.isPending} onPress={() => message.mutate(o.business!.id!)} />
                    {!delivery && o.collectFrom?.lat != null && (
                      <Button title="Directions" kind="secondary" small style={{ flex: 1 }}
                        onPress={() => void Linking.openURL(Platform.OS === "ios" ? `maps:?daddr=${o.collectFrom!.lat},${o.collectFrom!.lng}` : `geo:${o.collectFrom!.lat},${o.collectFrom!.lng}?q=${o.collectFrom!.lat},${o.collectFrom!.lng}`)} />
                    )}
                  </View>
                </Card>
              )}
              {o.status === "completed" && <Button title="Leave a review" onPress={() => router.push({ pathname: "/(customer)/review", params: { orderId: id, name: o.business?.name ?? "" } })} />}
              <Button title="View receipt" kind="secondary" onPress={() => router.push({ pathname: "/(customer)/order/receipt", params: { id } })} />
              <T v="caption" tone="ink3" center>Ordered {when(o.createdAt)}</T>
            </>
          );
        }}
      </Async>
    </Screen>
  );
}

function MoreButton({ onPress }: { onPress: () => void }) {
  return <IconButton icon={MoreHorizontal} label="More options" onPress={onPress} />;
}

function headline(o: Order) {
  const delivery = o.type === "delivery";
  switch (o.status) {
    case "pending_payment": return "Waiting for payment";
    case "ready": return delivery ? "Ready, going out soon" : "Ready to collect now";
    case "out_for_delivery": return "On its way";
    case "completed": return delivery ? "Delivered" : "Collected";
    case "cancelled": return "Cancelled";
    case "refunded": return "Refunded";
    default: return delivery ? "Arriving from" : "Ready for collection at";
  }
}

function Tracker({ o }: { o: Order }) {
  const delivery = o.type === "delivery";
  const steps = [
    o.paymentStatus === "pay_on_collection"
      ? { key: "paid", title: "Order placed", sub: `Pay ${money(o.total, o.currency)} when you collect` }
      : { key: "paid", title: "Paid", sub: o.paidAt ? money(o.total, o.currency) : "Waiting for payment" },
    { key: "preparing", title: "Preparing", sub: `${o.business?.name ?? "They"} ${o.status === "paid" ? "will start soon" : "has started your order"}` },
    { key: delivery ? "out_for_delivery" : "ready", title: delivery ? "On its way" : "Ready to collect", sub: "We'll text you when it's ready" },
    { key: "completed", title: delivery ? "Delivered" : "Collected", sub: "" },
  ];
  const order = ["pending_payment", "paid", "preparing", delivery ? "out_for_delivery" : "ready", "completed"];
  const at = order.indexOf(o.status === "ready" && delivery ? "preparing" : o.status ?? "");
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={`Order status: ${steps.find((s) => s.key === o.status)?.title ?? o.status}`}>
      {steps.map((s, i) => {
        const idx = order.indexOf(s.key);
        const done = idx < at || (s.key === "completed" && o.status === "completed");
        const current = idx === at && s.key !== "completed";
        const future = !done && !current;
        return (
          <View key={s.key} style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ alignItems: "center", width: 24 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: done ? colors.accent : future ? colors.surface : colors.white, borderWidth: current ? 2 : 0, borderColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
                {done && <Check size={14} color={colors.white} strokeWidth={2.5} />}
              </View>
              {i < steps.length - 1 && <View style={{ width: 2, flex: 1, minHeight: 22, backgroundColor: done ? colors.accent : colors.surface }} />}
            </View>
            <View style={{ flex: 1, paddingBottom: 16 }}>
              <T v="bodyStrong" tone={future ? "ink3" : "ink"}>{s.title}</T>
              {s.sub ? <T v="small" tone={future ? "ink3" : "ink2"}>{s.sub}</T> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
