import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Modal, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MessageCircle, Phone, X } from "lucide-react-native";
import { duration, money, time, when } from "@plug/api-client";
import { errorText, showError } from "@/components/biz";
import { SlotPicker } from "@/components/SlotPicker";
import { Async, Avatar, Badge, Button, Card, Divider, Header, IconButton, List, ListSkeleton, Row, Screen, Section, SumRow, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Booking = Schemas["BookingViewsBookingView"];

const STATUS: Record<string, { label: string; kind: "positive" | "warn" | "danger" | "neutral" }> = {
  confirmed: { label: "Confirmed", kind: "positive" }, pending_payment: { label: "Awaiting payment", kind: "warn" }, held: { label: "Being booked", kind: "warn" },
  completed: { label: "Done", kind: "positive" }, no_show: { label: "No-show", kind: "danger" }, cancelled: { label: "Cancelled", kind: "neutral" },
};

/** B14 Booking details: client, service, money, notes; reschedule, take cash, mark complete, no-show or cancel. */
export default function Appointment() {
  const { id: bookingId } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { id, p, timezone, can } = useBiz();
  const q = useQuery({ queryKey: ["appointment", id, bookingId], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/bookings/{id}", { params: p({ id: bookingId }) })) });
  const [moving, setMoving] = useState(false);
  const refresh = () => { for (const k of ["appointment", "today", "calendar", "requests", "money", "transactions"]) void qc.invalidateQueries({ queryKey: [k, id] }); };
  const path = p({ id: bookingId });
  const complete = useMutation({ mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/bookings/{id}/complete", { params: path })), onSuccess: refresh, onError: showError });
  const noShow = useMutation({ mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/bookings/{id}/no-show", { params: path })), onSuccess: refresh, onError: showError });
  const accept = useMutation({ mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/bookings/{id}/accept", { params: path })), onSuccess: refresh, onError: showError });
  const cash = useMutation({ mutationFn: (amount: number) => unwrap(api.POST("/v1/business/{businessId}/bookings/{id}/cash", { params: path, body: { amount } })), onSuccess: refresh, onError: showError });
  const cancel = useMutation({
    mutationFn: (reason: string) => unwrap(api.POST("/v1/business/{businessId}/bookings/{id}/cancel", { params: path, body: { reason } })),
    onSuccess: (o) => { refresh(); Alert.alert("Booking cancelled", o.refunded ? `${money(o.refunded, o.booking?.currency)} is on its way back to the client.` : "The client has been told."); },
    onError: showError,
  });
  const openClient = useMutation({
    mutationFn: (phone: string) => unwrap(api.GET("/v1/business/{businessId}/clients/lookup", { params: { ...p(), query: { phone } } })),
    onSuccess: (c) => c?.id && router.push({ pathname: "/(business)/client/[id]", params: { id: c.id } }),
    onError: showError,
  });
  const message = useMutation({
    mutationFn: (customerId: string) => unwrap(api.POST("/v1/business/{businessId}/conversations", { params: p(), body: { customerId } })),
    onSuccess: (c) => router.push({ pathname: "/(business)/conversation/[id]", params: { id: c.id! } }),
    onError: showError,
  });

  return (
    <Screen>
      <Header title="Booking" />
      <Async q={q}>
        {(b) => {
          const st = STATUS[b.status ?? ""] ?? { label: b.status ?? "", kind: "neutral" as const };
          const upcoming = b.status === "confirmed" && new Date(b.start!) > new Date();
          const started = new Date(b.start!) <= new Date();
          const addons = (b.addons ?? []) as { name?: string; price?: number }[];
          return (
            <>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Badge label={st.label} kind={st.kind} />
                {b.status === "confirmed" && !b.acceptedAt && <Badge kind="warn" label="Waiting for you to accept" />}
              </View>
              <Card>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Avatar name={b.customer?.name} size={48} />
                  <View style={{ flex: 1 }}>
                    <T v="heading">{b.customer?.name ?? "Client"}</T>
                    {b.customer?.phone && <T v="small" tone="ink2">{b.customer.phone}</T>}
                  </View>
                </View>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  {b.customer?.phone && <Button small kind="secondary" title="Call" icon={Phone} style={{ flex: 1 }} onPress={() => void Linking.openURL(`tel:${b.customer!.phone}`)} />}
                  {b.customer?.id && !b.customer.guest && <Button small kind="secondary" title="Message" icon={MessageCircle} style={{ flex: 1 }} loading={message.isPending} onPress={() => message.mutate(b.customer!.id!)} />}
                </View>
              </Card>
              <List>
                <Row title={b.service?.name ?? "Service"} sub={duration(b.service?.durationMin)} />
                <Row title={when(b.start, timezone)} sub={`Until ${time(b.end, timezone)}`} />
                {b.staff?.name && <Row title="With" right={b.staff.name} />}
                {b.location && <Row title={b.location.mobile ? "At the client's address" : b.location.name ?? "Location"} sub={b.location.address ?? b.location.areaLabel} />}
              </List>
              <Section title="Payment">
                <Card>
                  <SumRow label={b.service?.name ?? "Service"} value={money((b.price ?? 0) - addons.reduce((n, a) => n + (a.price ?? 0), 0), b.currency)} />
                  {addons.map((a, i) => <SumRow key={i} label={a.name ?? "Add-on"} value={money(a.price, b.currency)} />)}
                  {!!b.discount && <SumRow label="Discount" value={`−${money(b.discount, b.currency)}`} />}
                  <Divider space={4} />
                  <SumRow label="Total" value={money(b.total, b.currency)} strong />
                  <SumRow label="Paid" value={money(b.amountPaid, b.currency)} />
                  <SumRow label="Still to pay" value={money(b.balanceDue, b.currency)} strong={!!b.balanceDue} />
                </Card>
              </Section>
              {b.notes && <Card tint><T v="small" tone="ink2">Notes from the client</T><T>{b.notes}</T></Card>}
              {b.customer?.phone && <List><Row title="Client history and notes" chevron onPress={() => openClient.mutate(b.customer!.phone!)} /></List>}

              {b.status === "confirmed" && !b.acceptedAt && can("all_bookings") && <Button testID="accept-booking" title="Accept booking" loading={accept.isPending} onPress={() => accept.mutate()} />}
              {b.status === "confirmed" && (b.balanceDue ?? 0) > 0 && (
                <Button kind="secondary" title={`Took ${money(b.balanceDue, b.currency)} in cash`} loading={cash.isPending}
                  onPress={() => Alert.alert("Record a cash payment?", `${money(b.balanceDue, b.currency)} paid in person.`, [{ text: "Cancel", style: "cancel" }, { text: "Record", onPress: () => cash.mutate(b.balanceDue!) }])} />
              )}
              {b.status === "confirmed" && started && <Button testID="mark-complete" title="Mark complete" loading={complete.isPending} onPress={() => complete.mutate()} />}
              {b.status === "confirmed" && <Button kind="secondary" title="Reschedule" onPress={() => setMoving(true)} />}
              {b.status === "confirmed" && started && <Button kind="secondary" title="Didn't show up" loading={noShow.isPending}
                onPress={() => Alert.alert("Mark as a no-show?", "Your no-show policy applies to the deposit.", [{ text: "Cancel", style: "cancel" }, { text: "No-show", style: "destructive", onPress: () => noShow.mutate() }])} />}
              {(upcoming || b.status === "pending_payment") && <Button kind="danger" title="Cancel booking" loading={cancel.isPending}
                onPress={() => Alert.alert("Cancel this booking?", "The client is refunded in full and gets a text.", [{ text: "Keep it", style: "cancel" }, { text: "Cancel booking", style: "destructive", onPress: () => cancel.mutate("Cancelled by the business") }])} />}
              <Reschedule visible={moving} b={b} onClose={() => setMoving(false)} onDone={refresh} />
            </>
          );
        }}
      </Async>
    </Screen>
  );
}

function Reschedule({ visible, b, onClose, onDone }: { visible: boolean; b: Booking; onClose: () => void; onDone: () => void }) {
  const { id, p, timezone } = useBiz();
  const [day, setDay] = useState<string>();
  const [slot, setSlot] = useState<{ start?: string; staffIds?: string[] }>();
  const avail = useQuery({
    queryKey: ["availability", b.service?.id, b.staff?.id, "biz-reschedule"],
    queryFn: () => unwrap(api.GET("/v1/businesses/{businessId}/availability", { params: { path: { businessId: id }, query: { serviceId: b.service!.id!, staffId: b.staff?.id, from: new Date().toISOString().slice(0, 10), days: 28 } } })),
    enabled: visible && !!b.service?.id,
  });
  const move = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/bookings/{id}/reschedule", { params: p({ id: b.id! }), body: { start: slot!.start!, staffId: b.staff?.id } })),
    onSuccess: () => { onDone(); onClose(); },
  });
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: 20, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T v="title">Move booking</T>
          <IconButton icon={X} label="Close" onPress={onClose} />
        </View>
        <T tone="ink2">Now {when(b.start, timezone)}. The client gets a text with the new time.</T>
        {avail.isLoading ? <ListSkeleton /> : <SlotPicker days={avail.data?.days ?? []} tz={timezone} day={day} onDay={setDay} value={slot?.start} onPick={setSlot} />}
        <View style={{ flex: 1 }} />
        {move.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(move.error)}</T>}
        <Button title={slot?.start ? `Move to ${when(slot.start, timezone)}` : "Pick a time"} disabled={!slot?.start} loading={move.isPending} onPress={() => move.mutate()} />
      </SafeAreaView>
    </Modal>
  );
}
