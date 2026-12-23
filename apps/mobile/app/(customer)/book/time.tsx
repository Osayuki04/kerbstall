import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { CalendarX } from "lucide-react-native";
import { View } from "react-native";
import { money, when } from "@plug/api-client";
import { SlotPicker } from "@/components/SlotPicker";
import { Async, Chip, Chips, Empty, Header, Screen, T, Ticket } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBookingDraft } from "@/stores/booking";

const today = () => new Date().toISOString().slice(0, 10);

/** C11 Pick a time: who, which day, which slot. Slots are 15-minute steps from the availability engine. */
export default function PickTime() {
  const d = useBookingDraft();
  const [staffId, setStaffId] = useState<string | undefined>(d.staffId);
  const [day, setDay] = useState<string>();
  const q = useQuery({
    queryKey: ["availability", d.serviceId, staffId, d.addonIds],
    queryFn: () =>
      unwrap(
        api.GET("/v1/businesses/{businessId}/availability", {
          params: { path: { businessId: d.businessId! }, query: { serviceId: d.serviceId!, staffId, addonIds: d.addonIds.length ? d.addonIds : undefined, from: today(), days: 28 } },
        }),
      ),
    enabled: !!d.businessId && !!d.serviceId,
  });
  const tz = q.data?.timezone ?? "Europe/London";

  return (
    <Screen
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
      footer={<Ticket testID="continue" label={d.start ? when(d.start, tz) : "Pick a time"} total={d.price != null ? money(d.price, d.currency) : d.serviceName ?? ""} action="Continue" disabled={!d.start} onPress={() => router.push("/(customer)/book/checkout")} />}
    >
      <Header title="Choose a time" />
      <View style={{ gap: 2 }}>
        <T v="display">{d.serviceName}</T>
        <T v="small" tone="ink2">{d.businessName}</T>
      </View>
      <Async
        q={q}
        empty={(a) => (a.days?.some((x) => x.slots?.length) ? null : <Empty icon={CalendarX} title="No free times in the next four weeks" body={`Message ${d.businessName ?? "them"} and they may fit you in.`} />)}
      >
        {(a) => (
          <>
            {a.staff && a.staff.length > 1 && (
              <Chips>
                <Chip label="Anyone" on={!staffId} onPress={() => { setStaffId(undefined); d.set({ start: undefined, staffId: undefined }); }} />
                {a.staff.map((s) => (
                  <Chip key={s.id} label={s.name ?? ""} on={staffId === s.id} onPress={() => { setStaffId(s.id); d.set({ start: undefined, staffId: s.id }); }} />
                ))}
              </Chips>
            )}
            <SlotPicker
              days={a.days ?? []}
              tz={tz}
              day={day}
              onDay={(x) => { setDay(x); d.set({ start: undefined }); }}
              value={d.start}
              onPick={(s) => d.set({ start: s.start, staffId: staffId ?? s.staffIds?.[0], timezone: tz })}
            />
          </>
        )}
      </Async>
    </Screen>
  );
}
