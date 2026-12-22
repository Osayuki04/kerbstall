import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { errorText } from "@/components/biz";
import { WeekHours, closedWeek, fromShifts, toRows, validWeek } from "@/components/WeekHours";
import { Async, Button, Header, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

/** Opening hours for a location (B24, B42). One stretch a day; staff hours narrow it further. */
export default function Hours() {
  const { locationId: param } = useLocalSearchParams<{ locationId?: string }>();
  const qc = useQueryClient();
  const { id, p } = useBiz();
  const locations = useQuery({ queryKey: ["locations", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/locations", { params: p() })) });
  const location = param ? locations.data?.find((l) => l.id === param) : locations.data?.find((l) => l.main) ?? locations.data?.[0];
  const locationId = param ?? location?.id;
  const hours = useQuery({
    queryKey: ["hours", id, locationId],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/locations/{locationId}/hours", { params: p({ locationId: locationId! }) })),
    enabled: !!locationId,
  });
  const [days, setDays] = useState(closedWeek);
  useEffect(() => { if (hours.data) setDays(fromShifts(hours.data)); }, [hours.data]);
  const save = useMutation({
    mutationFn: () => unwrap(api.PUT("/v1/business/{businessId}/locations/{locationId}/hours", { params: p({ locationId: locationId! }), body: toRows(days) })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["hours", id] }); router.back(); },
  });

  return (
    <Screen bottom={<Button title="Save hours" disabled={!validWeek(days)} loading={save.isPending} onPress={() => save.mutate()} />}>
      <Header title="Opening hours" />
      {(locations.data?.length ?? 0) > 1 && location && <T v="small" tone="ink2">{location.name}</T>}
      <Async q={hours}>{() => <WeekHours value={days} onChange={setDays} />}</Async>
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
    </Screen>
  );
}
