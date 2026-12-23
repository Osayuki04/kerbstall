import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { CalendarCheck, Clock, XCircle } from "lucide-react-native";
import { money, when } from "@plug/api-client";
import { Button, Card, ErrorView, Loading, Screen, SumRow, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBookingDraft } from "@/stores/booking";

const WAITING = ["held", "pending_payment"];

/** C13 Booking confirmed. Polls until the payment webhook confirms the booking: the app never confirms it itself. */
export default function Confirmed() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const reset = useBookingDraft((s) => s.reset);
  const q = useQuery({
    queryKey: ["booking", id],
    queryFn: () => unwrap(api.GET("/v1/bookings/{id}", { params: { path: { id } } })),
    refetchInterval: (query) => (WAITING.includes(query.state.data?.status ?? "") ? 2000 : false),
  });
  if (q.isLoading) return <Screen><Loading label="Confirming your booking" /></Screen>;
  if (q.isError || !q.data) return <Screen><ErrorView retry={() => q.refetch()} /></Screen>;

  const b = q.data;
  const waiting = WAITING.includes(b.status ?? "");
  const failed = b.status === "cancelled";
  const Icon = waiting ? Clock : failed ? XCircle : CalendarCheck;
  return (
    <Screen
      bottom={
        <>
          <Button testID="view-booking" title="View booking" onPress={() => { reset(); router.replace({ pathname: "/(customer)/booking/[id]", params: { id } }); }} />
          <Button title="Done" kind="secondary" onPress={() => { reset(); router.replace("/(customer)/(tabs)/bookings"); }} />
        </>
      }
    >
      <View style={{ alignItems: "center", gap: 12, paddingTop: 48 }}>
        <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: waiting || failed ? colors.surface : colors.surface, alignItems: "center", justifyContent: "center" }}>
          <Icon size={40} color={waiting || failed ? colors.ink2 : colors.accent} strokeWidth={1.75} />
        </View>
        <T v="display" center testID={waiting ? "booking-waiting" : failed ? "booking-failed" : "booking-confirmed"}>
          {waiting ? "Finishing payment" : failed ? "Booking not made" : "You're booked"}
        </T>
        <T tone="ink2" center>
          {waiting
            ? "This updates by itself in a moment."
            : failed
              ? "The payment did not finish in time, so the slot was released. Nothing was taken."
              : `${b.business?.name ?? "They"} will see you then. We'll remind you the day before.`}
        </T>
      </View>
      {!failed && (
        <Card>
          <T v="heading">{b.service?.name}</T>
          <T v="small" tone="ink2">{b.business?.name}{b.staff?.name ? ` · with ${b.staff.name}` : ""}</T>
          <T v="small" tone="accent">{when(b.start, b.business?.timezone)}</T>
          <View style={{ marginTop: 8 }}>
            <SumRow label="Paid" value={money(b.amountPaid, b.currency)} />
            {b.balanceDue ? <SumRow label="Pay at the appointment" value={money(b.balanceDue, b.currency)} /> : null}
          </View>
        </Card>
      )}
    </Screen>
  );
}
