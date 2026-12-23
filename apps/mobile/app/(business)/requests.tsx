import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { Inbox } from "lucide-react-native";
import { money, when } from "@plug/api-client";
import { showError } from "@/components/biz";
import { Async, Avatar, Badge, Button, Card, Empty, Header, Screen, Segmented, T, Toggle } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Booking = Schemas["BookingViewsBookingView"];
type Tab = "new" | "accepted" | "declined";

const bucket = (b: Booking): Tab =>
  b.status === "cancelled" ? "declined" : b.status === "confirmed" && b.acceptedAt ? "accepted" : "new";

/** B13 Requests: new bookings to accept or decline, the ones already accepted or declined, and auto-accept. */
export default function Requests() {
  const qc = useQueryClient();
  const { id, p, business, timezone, role, refetch } = useBiz();
  const [tab, setTab] = useState<Tab>("new");
  const q = useQuery({ queryKey: ["requests", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/booking-requests", { params: p() })) });
  const done = () => { void qc.invalidateQueries({ queryKey: ["requests", id] }); void qc.invalidateQueries({ queryKey: ["today", id] }); void qc.invalidateQueries({ queryKey: ["calendar", id] }); };
  const accept = useMutation({ mutationFn: (bid: string) => unwrap(api.POST("/v1/business/{businessId}/bookings/{id}/accept", { params: p({ id: bid }) })), onSuccess: done, onError: showError });
  const decline = useMutation({ mutationFn: (bid: string) => unwrap(api.POST("/v1/business/{businessId}/bookings/{id}/decline", { params: p({ id: bid }), body: {} })), onSuccess: done, onError: showError });
  const auto = useMutation({
    mutationFn: (v: boolean) => unwrap(api.PUT("/v1/business/{businessId}/policies", { params: p(), body: { autoAccept: v } })),
    onSuccess: () => void refetch(),
    onError: showError,
  });

  const all = q.data ?? [];
  const counts = { new: 0, accepted: 0, declined: 0 } as Record<Tab, number>;
  for (const b of all) counts[bucket(b)]++;
  const list = all.filter((b) => bucket(b) === tab);

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Header title="Requests" />
      <Segmented<Tab> options={[{ key: "new", label: `New (${counts.new})` }, { key: "accepted", label: "Accepted" }, { key: "declined", label: "Declined" }]} value={tab} onChange={setTab} />
      <Async q={q} empty={() => (list.length ? null : <Empty icon={Inbox} title={tab === "new" ? "No new requests" : tab === "accepted" ? "Nothing accepted this week" : "Nothing declined"} />)}>
        {() => (
          <View style={{ gap: 12 }}>
            {list.map((b) => {
              const waitingPay = b.status === "pending_payment" || b.status === "held";
              return (
                <Card key={b.id} onPress={() => router.push({ pathname: "/(business)/appointment/[id]", params: { id: b.id! } })}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Avatar name={b.customer?.name} size={40} />
                    <View style={{ flex: 1 }}>
                      <T v="bodyStrong">{b.customer?.name ?? "Client"}</T>
                      <T v="small" tone="ink2">{b.service?.name} · {when(b.start, timezone)}</T>
                    </View>
                    <T v="bodyStrong">{money(b.total, b.currency)}</T>
                  </View>
                  {b.notes && <T v="small" tone="ink2">"{b.notes}"</T>}
                  <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                    {waitingPay ? <Badge kind="warn" label="Waiting for payment" />
                      : b.amountPaid ? <Badge label={`${money(b.amountPaid, b.currency)} paid`} /> : b.payInPerson ? <Badge kind="neutral" label="Pays in person" /> : null}
                    {b.source === "marketplace" && <Badge kind="neutral" label="From Kerbstall search" />}
                  </View>
                  {tab === "new" && !waitingPay && b.status === "confirmed" && !b.acceptedAt && (
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      <Button kind="secondary" title="Decline" style={{ flex: 1 }} loading={decline.isPending && decline.variables === b.id}
                        onPress={() => Alert.alert("Decline this booking?", `${b.customer?.name ?? "The client"} gets a full refund and a text.`, [{ text: "Keep it", style: "cancel" }, { text: "Decline", style: "destructive", onPress: () => decline.mutate(b.id!) }])} />
                      <Button testID={`accept-${b.id}`} title="Accept" style={{ flex: 1 }} loading={accept.isPending && accept.variables === b.id} onPress={() => accept.mutate(b.id!)} />
                    </View>
                  )}
                </Card>
              );
            })}
          </View>
        )}
      </Async>
      {role === "owner" && (
        <Card>
          <Toggle label="Auto-accept bookings" sub="Paid bookings are confirmed straight away. Turn off to review each one first." value={business?.autoAccept !== false} onChange={(v) => auto.mutate(v)} />
        </Card>
      )}
    </Screen>
  );
}
