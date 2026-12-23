import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { ClipboardList } from "lucide-react-native";
import { money, time } from "@plug/api-client";
import { TabTitle, showError } from "@/components/biz";
import { Async, Avatar, Badge, Button, Card, Empty, Segmented, Screen, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { advanceOrder, nextStep, type OrderStep } from "@/lib/orders";

type Order = Schemas["OrderViewsOrderView"];
type Col = "new" | "preparing" | "ready" | "out";

const PAID: Record<string, { label: string; kind: "positive" | "warn" | "neutral" }> = {
  paid: { label: "Paid", kind: "positive" }, pay_on_collection: { label: "Pay on collection", kind: "warn" }, awaiting_payment: { label: "Awaiting payment", kind: "warn" },
  not_paid: { label: "Not paid", kind: "neutral" }, refunded: { label: "Refunded", kind: "neutral" },
};

/** B27 Orders: plates left, then New, Preparing and Ready columns with one tap to move each order on. */
export default function Orders() {
  const qc = useQueryClient();
  const { id, p, timezone } = useBiz();
  const [col, setCol] = useState<Col>("new");
  const board = useQuery({ queryKey: ["board", id, "current"], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/orders/board", { params: p() })), refetchInterval: 15_000 });
  const move = useMutation({
    mutationFn: ({ o, to }: { o: Order; to: OrderStep }) => advanceOrder(id, o.id!, to),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["board", id] }); void qc.invalidateQueries({ queryKey: ["drops", id] }); },
    onError: showError,
  });

  const b = board.data;
  const cols: Record<Col, Order[]> = { new: b?.newOrders ?? [], preparing: b?.preparing ?? [], ready: b?.ready ?? [], out: b?.outForDelivery ?? [] };
  const options: { key: Col; label: string }[] = [
    { key: "new", label: `New (${cols.new.length})` },
    { key: "preparing", label: `Preparing (${cols.preparing.length})` },
    { key: "ready", label: `Ready (${cols.ready.length})` },
    ...(cols.out.length ? [{ key: "out" as Col, label: `Out (${cols.out.length})` }] : []),
  ];
  const sub = b?.drop ? `${b.drop.title}${b.drop.orderCutoff ? ` · cut-off ${time(b.drop.orderCutoff, timezone)}` : ""}` : undefined;

  return (
    <Screen refreshing={board.isRefetching} onRefresh={() => void board.refetch()}>
      <TabTitle title="Orders" sub={sub} onAdd={() => router.push("/(business)/add-booking")} addLabel="Add an order" />
      {(b?.itemsLeft?.length ?? 0) > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
          {b!.itemsLeft!.map((i) => (
            <View key={i.productId} style={{ minWidth: 100, backgroundColor: colors.white, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12 }}>
              <T v="caption" tone="ink2" lines={1}>{i.name}</T>
              <T v="bodyStrong" tone={i.soldOut ? "ink3" : "ink"}>{i.soldOut ? "Sold out" : `${i.qtyLeft} left`}</T>
            </View>
          ))}
        </ScrollView>
      )}
      <Segmented options={options} value={col} onChange={setCol} />
      <Async q={board} empty={() => (cols[col].length ? null : <Empty icon={ClipboardList} title={col === "new" ? "No new orders" : col === "preparing" ? "Nothing cooking" : "Nothing waiting"} body={col === "new" ? "New orders land here the moment they are paid." : undefined} />)}>
        {() => (
          <View style={{ gap: 12 }}>
            {cols[col].map((o) => {
              const a = nextStep(o);
              const paid = PAID[o.paymentStatus ?? ""];
              return (
                <Card key={o.id} onPress={() => router.push({ pathname: "/(business)/order/[id]", params: { id: o.id! } })}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Avatar name={o.customer?.name} size={40} />
                    <View style={{ flex: 1 }}>
                      <T v="bodyStrong">{o.customer?.name ?? "Guest"}</T>
                      <T v="small" tone="ink2">{o.code} · {o.type === "delivery" ? "deliver" : "collect"} {o.slot?.start ? time(o.slot.start, timezone) : ""}</T>
                    </View>
                    {paid && <Badge label={paid.label} kind={paid.kind} />}
                  </View>
                  <T v="small" tone="ink2">{o.summary ?? (o.lines ?? []).map((l) => `${l.qty} × ${l.name}${l.addons?.length ? ` · ${l.addons.join(", ")}` : ""}`).join(" · ")}</T>
                  {o.notes && <T v="small" tone="ink3">Note: {o.notes}</T>}
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <T v="bodyStrong" style={{ flex: 1 }}>{money(o.total, o.currency)}</T>
                  </View>
                  {a && <Button testID={`order-action-${o.id}`} title={a.title} loading={move.isPending && move.variables?.o.id === o.id} onPress={() => move.mutate({ o, to: a.to })} />}
                </Card>
              );
            })}
          </View>
        )}
      </Async>
    </Screen>
  );
}
