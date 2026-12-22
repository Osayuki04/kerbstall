import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { CalendarX } from "lucide-react-native";
import { ApiError, when } from "@plug/api-client";
import { SlotPicker } from "@/components/SlotPicker";
import { Async, Button, Empty, Header, Note, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBookingDraft } from "@/stores/booking";

/** C15, change time: the same slot picker, then one reschedule call. What was paid carries over. */
export default function Reschedule() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = useBookingDraft();
  const qc = useQueryClient();
  const [day, setDay] = useState<string>();
  const [start, setStart] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["availability", d.serviceId, d.staffId, "reschedule"],
    queryFn: () =>
      unwrap(api.GET("/v1/businesses/{businessId}/availability", { params: { path: { businessId: d.businessId! }, query: { serviceId: d.serviceId!, staffId: d.staffId, from: new Date().toISOString().slice(0, 10), days: 28 } } })),
    enabled: !!d.businessId && !!d.serviceId,
  });
  const tz = q.data?.timezone ?? "Europe/London";
  const move = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/bookings/{id}/reschedule", { params: { path: { id } }, body: { start: start!, staffId: d.staffId } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["booking", id] });
      void qc.invalidateQueries({ queryKey: ["my-bookings"] });
      router.back();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "slot-taken") { setStart(undefined); void q.refetch(); setError("Someone just took that time. Pick another."); }
      else setError(e instanceof Error ? e.message : "That did not work. Try again.");
    },
  });

  return (
    <Screen bottom={<Button title={start ? `Move to ${when(start, tz)}` : "Pick a new time"} disabled={!start} loading={move.isPending} onPress={() => move.mutate()} />}>
      <Header title="Change time" />
      <T v="heading">{d.serviceName}</T>
      <Note>Your deposit moves to the new time.</Note>
      <Async q={q} empty={(a) => (a.days?.some((x) => x.slots?.length) ? null : <Empty icon={CalendarX} title="No other free times" body="Message the business and they may fit you in." />)}>
        {(a) => <SlotPicker days={a.days ?? []} tz={tz} day={day} onDay={(x) => { setDay(x); setStart(undefined); }} value={start} onPick={(s) => setStart(s.start)} />}
      </Async>
      {error && <T v="small" tone="danger" accessibilityRole="alert">{error}</T>}
    </Screen>
  );
}
