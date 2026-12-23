import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { MapPin } from "lucide-react-native";
import { money } from "@plug/api-client";
import { Dot, errorText, showError } from "@/components/biz";
import { Async, Button, Card, Empty, Header, Note, Screen, Segmented, Stepper, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { clock, dayTitle, minutesOf } from "@/lib/tz";

type Drop = Awaited<ReturnType<typeof loadDrop>>;
const loadDrop = (businessId: string, dropId: string) =>
  unwrap(api.GET("/v1/business/{businessId}/drops/{dropId}", { params: { path: { businessId, dropId } } }));

/** B26 Collection and delivery: each slot with orders booked and its cap, and where people collect. */
export default function Fulfilment() {
  const { dropId: param } = useLocalSearchParams<{ dropId?: string }>();
  const qc = useQueryClient();
  const { id, p, timezone, currency, business } = useBiz();
  const uk = (business?.country ?? "GB") === "GB";
  const [tab, setTab] = useState<"collection" | "delivery">("collection");

  const drops = useQuery({
    queryKey: ["drops", id],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/drops", { params: p() })),
    enabled: !param,
  });
  const dropId = param ?? (drops.data ?? []).find((d) => d.status !== "closed")?.id;
  const drop = useQuery({ queryKey: ["drop", id, dropId], queryFn: () => loadDrop(id!, dropId!), enabled: !!id && !!dropId });
  const locations = useQuery({ queryKey: ["locations", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/locations", { params: p() })) });
  const where = locations.data?.find((l) => l.main) ?? locations.data?.[0];

  const cap = useMutation({
    mutationFn: (v: { slotId: string; maxOrders: number }) =>
      unwrap(api.PUT("/v1/business/{businessId}/drops/{dropId}/slots/{slotId}", { params: p({ dropId: dropId!, slotId: v.slotId }), body: { maxOrders: v.maxOrders } })),
    onMutate: (v) => {
      const prev = qc.getQueryData<Drop>(["drop", id, dropId]);
      if (prev) qc.setQueryData(["drop", id, dropId], { ...prev, slots: prev.slots?.map((s) => (s.id === v.slotId ? { ...s, maxOrders: v.maxOrders, placesLeft: v.maxOrders - (s.ordersCount ?? 0), full: v.maxOrders <= (s.ordersCount ?? 0) } : s)) });
      return { prev };
    },
    onError: (e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(["drop", id, dropId], ctx.prev); showError(e); },
    onSuccess: (d) => qc.setQueryData(["drop", id, dropId], d),
  });

  if (!param && drops.data && !dropId) {
    return (
      <Screen>
        <Header title="Collection & delivery" />
        <Empty title="No drop on" body="Slots come from a drop's collection window. Start a drop to set them." action={<Button title="New drop" onPress={() => router.replace("/(business)/drops/new")} />} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="Collection & delivery" />
      <Segmented options={[{ key: "collection", label: "Collection" }, { key: "delivery", label: "Delivery" }]} value={tab} onChange={setTab} />
      <Async q={drop}>
        {(d) => {
          const list = (d.slots ?? []).filter((s) => s.type === tab);
          const closed = d.status === "closed";
          return (
            <View style={{ gap: 16 }}>
              <T v="caption" tone="ink3" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>
                {d.dropDate ? dayTitle(d.dropDate) : ""} · {tab} slots
              </T>
              {tab === "delivery" && !d.deliveryEnabled ? (
                <Empty title="Delivery is off" body="Turn on delivery for this drop to add delivery slots." action={d.status === "draft" ? <Button small kind="secondary" title="Edit drop" onPress={() => router.push({ pathname: "/(business)/drops/new", params: { id: d.id! } })} /> : undefined} />
              ) : list.length === 0 ? (
                <Empty title="No slots" body="This drop has no slots of this kind." />
              ) : (
                <Card style={{ paddingVertical: 4 }}>
                  {list.map((s, i) => (
                    <View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                      <Dot color={s.full ? colors.ink3 : colors.accent} />
                      <View style={{ flex: 1 }}>
                        <T v="bodyStrong">{clock(minutesOf(s.start!, timezone))}</T>
                        <T v="caption" tone="ink2">{s.ordersCount} of {s.maxOrders} orders booked</T>
                      </View>
                      <T v="caption" tone="ink2">Max</T>
                      {closed ? <T v="bodyStrong">{s.maxOrders}</T> : (
                        <Stepper label={`Most orders at ${clock(minutesOf(s.start!, timezone))}`} value={s.maxOrders ?? 1} min={Math.max(1, s.ordersCount ?? 0)} max={99}
                          onChange={(v) => cap.mutate({ slotId: s.id!, maxOrders: v })} />
                      )}
                    </View>
                  ))}
                </Card>
              )}
              {tab === "collection" ? (
                <View style={{ gap: 6 }}>
                  <T v="small" tone="ink2">Collection address</T>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 14 }}>
                    <MapPin size={18} color={colors.ink2} strokeWidth={1.75} />
                    <T v="body" style={{ flex: 1 }}>{where ? [where.addressLine1, where.city, where.postcode].filter(Boolean).join(", ") : "No address yet"}</T>
                  </View>
                  <T v="caption" tone="ink3">Only shown to customers after they pay.</T>
                </View>
              ) : d.deliveryEnabled ? (
                <Note>
                  {`Delivering within ${Math.round(((d.deliveryRadiusKm ?? 0) / (uk ? 1.609344 : 1)) * 10) / 10} ${uk ? "miles" : "km"} for ${money(d.deliveryFee, currency)}. Customers outside that area only see collection.`}
                </Note>
              ) : null}
              {cap.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(cap.error)}</T>}
            </View>
          );
        }}
      </Async>
    </Screen>
  );
}
