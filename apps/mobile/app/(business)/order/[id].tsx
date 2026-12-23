import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, Linking, View } from "react-native";
import { MessageCircle, Phone } from "lucide-react-native";
import { money, time, when } from "@plug/api-client";
import { showError } from "@/components/biz";
import { Async, Avatar, Badge, Button, Card, Divider, Header, List, Row, Screen, Section, SumRow, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { advanceOrder, nextStep, type OrderStep } from "@/lib/orders";

const STATUS: Record<string, string> = {
  pending_payment: "Awaiting payment", paid: "New", preparing: "Preparing", ready: "Ready to collect", out_for_delivery: "Out for delivery",
  completed: "Done", cancelled: "Cancelled", refunded: "Refunded",
};

/** Order details for the business: lines, payment, the customer, and the next step. */
export default function BusinessOrder() {
  const { id: orderId } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { id, p, timezone } = useBiz();
  const q = useQuery({ queryKey: ["biz-order", id, orderId], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/orders/{id}", { params: p({ id: orderId }) })) });
  const done = () => { void qc.invalidateQueries({ queryKey: ["biz-order", id, orderId] }); void qc.invalidateQueries({ queryKey: ["board", id] }); };
  const move = useMutation({ mutationFn: (to: OrderStep) => advanceOrder(id, orderId, to), onSuccess: done, onError: showError });
  const cancel = useMutation({ mutationFn: (reason: string) => unwrap(api.POST("/v1/business/{businessId}/orders/{id}/cancel", { params: p({ id: orderId }), body: { reason } })), onSuccess: done, onError: showError });
  const refund = useMutation({ mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/orders/{id}/refund", { params: p({ id: orderId }), body: {} })), onSuccess: done, onError: showError });
  const message = useMutation({
    mutationFn: (customerId: string) => unwrap(api.POST("/v1/business/{businessId}/conversations", { params: p(), body: { customerId } })),
    onSuccess: (c) => router.push({ pathname: "/(business)/conversation/[id]", params: { id: c.id! } }),
    onError: showError,
  });

  return (
    <Screen>
      <Header title={q.data ? `Order ${q.data.code ?? ""}` : "Order"} />
      <Async q={q}>
        {(o) => {
          const step = nextStep(o);
          return (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Badge label={STATUS[o.status ?? ""] ?? o.status ?? ""} kind={o.status === "cancelled" || o.status === "refunded" ? "neutral" : "positive"} />
                <Badge label={o.paymentStatus === "paid" ? "Paid" : (o.paymentStatus ?? "").replace(/_/g, " ")} kind={o.paymentStatus === "paid" ? "positive" : "warn"} />
              </View>
              <Card>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Avatar name={o.customer?.name} />
                  <View style={{ flex: 1 }}>
                    <T v="bodyStrong">{o.customer?.name ?? "Guest"}</T>
                    <T v="small" tone="ink2">{o.type === "delivery" ? "Delivery" : "Collection"}{o.slot?.start ? ` · ${time(o.slot.start, timezone)}${o.slot.end ? ` to ${time(o.slot.end, timezone)}` : ""}` : ""}</T>
                  </View>
                </View>
                {o.type === "delivery" && o.deliveryAddress && <T v="small" tone="ink2">{Object.values(o.deliveryAddress as unknown as Record<string, string>).filter(Boolean).join(", ")}</T>}
                <View style={{ flexDirection: "row", gap: 10 }}>
                  {o.customer?.phone && <Button small kind="secondary" title="Call" icon={Phone} style={{ flex: 1 }} onPress={() => void Linking.openURL(`tel:${o.customer!.phone}`)} />}
                  {o.customer?.id && !o.customer.guest && <Button small kind="secondary" title="Message" icon={MessageCircle} style={{ flex: 1 }} loading={message.isPending} onPress={() => message.mutate(o.customer!.id!)} />}
                </View>
              </Card>
              <Section title="Items">
                <Card>
                  {(o.lines ?? []).map((l, i) => (
                    <View key={i} style={{ gap: 2 }}>
                      <SumRow label={`${l.qty} × ${l.name}`} value={money(l.total, o.currency)} />
                      {(l.addons?.length ?? 0) > 0 && <T v="caption" tone="ink3">{l.addons!.join(", ")}</T>}
                    </View>
                  ))}
                  <Divider space={4} />
                  {!!o.deliveryFee && <SumRow label="Delivery" value={money(o.deliveryFee, o.currency)} />}
                  {!!o.discount && <SumRow label="Discount" value={`−${money(o.discount, o.currency)}`} />}
                  <SumRow label="Total" value={money(o.total, o.currency)} strong />
                </Card>
              </Section>
              {o.notes && <Card tint><T v="small" tone="ink2">Note from {o.customer?.name?.split(" ")[0] ?? "the customer"}</T><T>{o.notes}</T></Card>}
              <List>
                <Row title="Placed" right={when(o.createdAt, timezone)} />
                {o.readyAt && <Row title="Ready" right={when(o.readyAt, timezone)} />}
                {o.completedAt && <Row title="Done" right={when(o.completedAt, timezone)} />}
                {o.drop && <Row title="Drop" right={o.drop.title} />}
              </List>
              {step && <Button testID="order-next" title={step.title} loading={move.isPending} onPress={() => move.mutate(step.to)} />}
              {o.cancellable && (
                <Button kind="danger" title="Cancel order" onPress={() => Alert.alert("Cancel this order?", o.paymentStatus === "paid" ? "The customer gets a full refund and a text." : "The customer gets a text.", [
                  { text: "Keep it", style: "cancel" },
                  { text: "Sold out", onPress: () => cancel.mutate("Sold out") },
                  { text: "Can't make it", style: "destructive", onPress: () => cancel.mutate("The kitchen can't fulfil this order") },
                ])} />
              )}
              {!o.cancellable && o.paymentStatus === "paid" && o.status === "completed" && (
                <Button kind="secondary" title="Refund" loading={refund.isPending} onPress={() => Alert.alert("Refund in full?", undefined, [{ text: "Cancel", style: "cancel" }, { text: "Refund", style: "destructive", onPress: () => refund.mutate() }])} />
              )}
              <View style={{ height: 8, backgroundColor: colors.bg }} />
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
