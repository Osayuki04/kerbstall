import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, Linking, Platform, View } from "react-native";
import { CalendarClock, MapPin, MessageCircle, Navigation, Star } from "lucide-react-native";
import { money, when } from "@plug/api-client";
import { Async, Badge, Button, Card, Divider, Header, ListSkeleton, Note, Screen, SumRow, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { pay, returnUrl } from "@/lib/pay";
import { useStripeSafe } from "@/lib/useStripeSafe";
import { useBookingDraft } from "@/stores/booking";

const STATUS: Record<string, { label: string; kind: "positive" | "neutral" | "danger" | "warn" | "solid" }> = {
  held: { label: "Waiting for payment", kind: "warn" },
  pending_payment: { label: "Waiting for payment", kind: "warn" },
  confirmed: { label: "Confirmed", kind: "positive" },
  completed: { label: "Done", kind: "neutral" },
  cancelled: { label: "Cancelled", kind: "neutral" },
  no_show: { label: "Missed", kind: "danger" },
};

/** C15 Booking details: when and where, what is paid, directions, message, change time, cancel, review. */
export default function BookingDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const stripe = useStripeSafe();
  const draft = useBookingDraft();
  const q = useQuery({
    queryKey: ["booking", id],
    queryFn: () => unwrap(api.GET("/v1/bookings/{id}", { params: { path: { id } } })),
    refetchInterval: (x) => (["held", "pending_payment"].includes(x.state.data?.status ?? "") ? 3000 : x.state.data?.status === "confirmed" && !x.state.data.acceptedAt ? 15000 : false),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["booking", id] });
    void qc.invalidateQueries({ queryKey: ["my-bookings"] });
  };

  const cancel = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/bookings/{id}/cancel", { params: { path: { id } }, body: {} })),
    onSuccess: (r) => {
      refresh();
      Alert.alert("Booking cancelled", r.refunded ? `${money(r.refunded, r.booking?.currency)} is on its way back to you. It can take 3 to 5 working days.` : r.depositKept ? "The deposit is kept, as this is inside the cancellation window." : undefined);
    },
    onError: () => Alert.alert("Could not cancel", "Try again, or message the business."),
  });
  const payNow = useMutation({
    mutationFn: async () => pay(await unwrap(api.POST("/v1/bookings/{id}/pay", { params: { path: { id } }, body: { returnUrl: returnUrl() } })), stripe),
    onSuccess: refresh,
  });
  const message = useMutation({
    mutationFn: (businessId: string) => unwrap(api.POST("/v1/conversations", { body: { businessId } })),
    onSuccess: (c) => router.push({ pathname: "/chat/[id]", params: { id: c.id!, title: c.business?.name ?? "" } }),
  });

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <Header title="Booking" />
      <Async q={q} skeleton={<ListSkeleton rows={3} />}>
        {(b) => {
          const tz = b.business?.timezone;
          const waiting = b.status === "confirmed" && !b.acceptedAt;
          const s = waiting ? { label: "Waiting for the business", kind: "warn" as const } : STATUS[b.status ?? ""] ?? { label: b.status ?? "", kind: "neutral" as const };
          const free = !!b.freeCancelUntil && new Date(b.freeCancelUntil) > new Date();
          const loc = b.location;
          const confirmed = b.status === "confirmed";
          return (
            <>
              <View style={{ gap: 6, alignItems: "flex-start" }}>
                <Badge label={s.label} kind={s.kind} />
                <T v="title">{b.service?.name}</T>
                <T tone="ink2">{b.business?.name}{b.staff?.name ? ` · with ${b.staff.name}` : ""}</T>
              </View>
              {waiting && <Note>{b.business?.name ?? "The business"} checks new bookings before accepting. We'll tell you as soon as they do. If they can't take it, any payment comes straight back.</Note>}
              <Card>
                <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                  <CalendarClock size={20} color={colors.ink} strokeWidth={1.75} />
                  <T v="bodyStrong">{when(b.start, tz)}</T>
                </View>
                {loc && (
                  <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                    <MapPin size={20} color={colors.ink} strokeWidth={1.75} />
                    <T style={{ flex: 1 }}>{loc.mobile ? "They come to you" : confirmed ? [loc.address, loc.postcode].filter(Boolean).join(", ") : loc.areaLabel ?? loc.name}</T>
                  </View>
                )}
                {!confirmed && loc && !loc.mobile && b.status !== "completed" && <T v="caption" tone="ink3">The full address shows once the booking is confirmed.</T>}
              </Card>
              <View>
                <SumRow label="Price" value={money(b.total, b.currency)} />
                {b.discount ? <SumRow label="Discount" value={`-${money(b.discount, b.currency)}`} /> : null}
                <SumRow label="Paid" value={money(b.amountPaid, b.currency)} />
                <Divider space={6} />
                <SumRow strong label={b.payInPerson ? "Pay in person" : "Pay at the appointment"} value={money(b.balanceDue, b.currency)} />
              </View>
              {b.openPayment && ["held", "pending_payment"].includes(b.status ?? "") && (
                <>
                  {b.holdExpiresAt && <Note>Pay before {when(b.holdExpiresAt, tz)} to keep this time.</Note>}
                  <Button title={`Pay ${money(b.openPayment.amount, b.currency)}`} onPress={() => payNow.mutate()} loading={payNow.isPending} />
                </>
              )}
              <View style={{ flexDirection: "row", gap: 10 }}>
                {confirmed && loc?.lat != null && loc.lng != null && !loc.mobile && (
                  <Button
                    title="Directions"
                    kind="secondary"
                    small
                    icon={Navigation}
                    style={{ flex: 1 }}
                    onPress={() => void Linking.openURL(Platform.OS === "ios" ? `maps:?daddr=${loc.lat},${loc.lng}` : `geo:${loc.lat},${loc.lng}?q=${loc.lat},${loc.lng}`)}
                  />
                )}
                {b.business?.id && <Button title="Message" kind="secondary" small icon={MessageCircle} style={{ flex: 1 }} loading={message.isPending} onPress={() => message.mutate(b.business!.id!)} />}
              </View>
              {b.canReschedule && (
                <Button
                  title="Change time"
                  kind="secondary"
                  onPress={() => {
                    draft.reset();
                    draft.set({ businessId: b.business?.id, businessName: b.business?.name, businessSlug: b.business?.slug, serviceId: b.service?.id, serviceName: b.service?.name, durationMin: b.service?.durationMin, staffId: b.staff?.id });
                    router.push({ pathname: "/(customer)/booking/reschedule", params: { id } });
                  }}
                />
              )}
              {b.canReview && <Button title="Leave a review" icon={Star} onPress={() => router.push({ pathname: "/(customer)/review", params: { appointmentId: id, name: b.business?.name ?? "" } })} />}
              {b.canCancel && (
                <>
                  <Note>{free ? `Free cancellation until ${when(b.freeCancelUntil, tz)}.` : "If you cancel now, the deposit is not refunded."}</Note>
                  <Button
                    title="Cancel booking"
                    kind="danger"
                    loading={cancel.isPending}
                    onPress={() =>
                      Alert.alert("Cancel this booking?", free ? "Your deposit will be refunded." : "The deposit is not refunded this close to the time.", [
                        { text: "Keep it", style: "cancel" },
                        { text: "Cancel booking", style: "destructive", onPress: () => cancel.mutate() },
                      ])
                    }
                  />
                </>
              )}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
