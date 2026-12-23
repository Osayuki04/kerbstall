import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { Bike, CalendarDays, Clock, Plus, X } from "lucide-react-native";
import { money } from "@plug/api-client";
import { errorText } from "@/components/biz";
import { Async, Button, Card, Chip, Chips, Empty, Field, IconButton, LinkText, Row, Screen, Stepper, T, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { addDays, at, clock, dayTitle, minutesOf, todayIn } from "@/lib/tz";

const TIMES = Array.from({ length: 35 }, (_, i) => 6 * 60 + i * 30); // 6am to 11pm
const SLOT_LENGTHS = [15, 30, 60];
const MILE = 1.609344;

type Line = { productId: string; name: string; photo?: string; price: number; qty: number; sold: number };

/** B25 New drop: the day, cut-off, dishes and plate counts, the collection window and delivery. Also edits a drop (?id=). */
export default function NewDrop() {
  const { id: editId } = useLocalSearchParams<{ id?: string }>();
  const qc = useQueryClient();
  const { id, p, timezone, currency, business } = useBiz();
  const today = todayIn(timezone);
  const uk = (business?.country ?? "GB") === "GB";

  const products = useQuery({ queryKey: ["products", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/products", { params: p() })) });
  const existing = useQuery({
    queryKey: ["drop", id, editId],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/drops/{dropId}", { params: p({ dropId: editId! }) })),
    enabled: !!editId,
  });

  const [title, setTitle] = useState("");
  const [day, setDay] = useState(addDays(today, 1));
  const [cutoff, setCutoff] = useState(14 * 60);
  const [from, setFrom] = useState(18 * 60);
  const [to, setTo] = useState(20 * 60);
  const [slotMins, setSlotMins] = useState(15);
  const [perSlot, setPerSlot] = useState(4);
  const [delivery, setDelivery] = useState(false);
  const [radius, setRadius] = useState("3");
  const [fee, setFee] = useState("2.50");
  const [lines, setLines] = useState<Line[]>([]);
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<"day" | "cutoff" | "window" | null>(null);

  const d = existing.data;
  useEffect(() => {
    if (!d) return;
    setTitle(d.title ?? "");
    if (d.dropDate) setDay(d.dropDate);
    if (d.orderCutoff) setCutoff(minutesOf(d.orderCutoff, timezone));
    if (d.collectionStart) setFrom(minutesOf(d.collectionStart, timezone));
    if (d.collectionEnd) setTo(minutesOf(d.collectionEnd, timezone));
    setDelivery(!!d.deliveryEnabled);
    if (d.deliveryRadiusKm) setRadius(String(Math.round((uk ? d.deliveryRadiusKm / MILE : d.deliveryRadiusKm) * 10) / 10));
    if (d.deliveryFee != null) setFee((d.deliveryFee / 100).toFixed(2));
    setLines((d.items ?? []).map((i) => ({ productId: i.productId!, name: i.name ?? "", photo: i.photo, price: i.price ?? 0, qty: i.qtyTotal ?? 0, sold: (i.qtyTotal ?? 0) - (i.qtyLeft ?? 0) })));
  }, [d, timezone, uk]);

  const draft = !d || d.status === "draft";
  const food = useMemo(() => (products.data ?? []).filter((x) => x.active !== false && x.kind !== "service"), [products.data]);
  const notAdded = food.filter((x) => !lines.some((l) => l.productId === x.id));

  const slots = useMemo(() => {
    const out: { start: string; end: string; type: string; maxOrders: number }[] = [];
    for (let t = from; t < to; t += slotMins) {
      const end = Math.min(t + slotMins, to);
      out.push({ start: at(day, t, timezone), end: at(day, end, timezone), type: "collection", maxOrders: perSlot });
      if (delivery) out.push({ start: at(day, t, timezone), end: at(day, end, timezone), type: "delivery", maxOrders: perSlot });
    }
    return out;
  }, [from, to, slotMins, perSlot, delivery, day, timezone]);

  const radiusKm = Number(radius) * (uk ? MILE : 1);
  const feeMinor = Math.round(Number(fee) * 100);
  const problem =
    !title.trim() ? "Give the drop a name." :
    !lines.some((l) => l.qty > 0) ? "Add at least one dish with plates." :
    to <= from ? "Collection must end after it starts." :
    cutoff > to ? "The cut-off must be before collection ends." :
    day === today && cutoff <= minutesOf(new Date().toISOString(), timezone) ? "That cut-off has already passed today." :
    delivery && (!(radiusKm > 0) || !(feeMinor >= 0)) ? "Set how far you deliver and the fee." : null;

  const body = () => ({
    title: title.trim(),
    dropDate: day,
    orderCutoff: at(day, cutoff, timezone),
    collectionStart: at(day, from, timezone),
    collectionEnd: at(day, to, timezone),
    deliveryEnabled: delivery,
    deliveryRadiusKm: delivery ? Math.round(radiusKm * 100) / 100 : undefined,
    deliveryFee: delivery ? feeMinor : undefined,
    items: lines.map((l) => ({ productId: l.productId, qty: l.qty, price: l.price })),
    slots: draft ? slots : undefined,
  });

  const save = useMutation({
    mutationFn: async (publish: boolean) => {
      const saved = editId
        ? await unwrap(api.PATCH("/v1/business/{businessId}/drops/{dropId}", { params: p({ dropId: editId }), body: body() }))
        : await unwrap(api.POST("/v1/business/{businessId}/drops", { params: p(), body: body() }));
      return publish && saved.status === "draft" ? unwrap(api.POST("/v1/business/{businessId}/drops/{dropId}/publish", { params: p({ dropId: saved.id! }) })) : saved;
    },
    onSuccess: (saved, publish) => {
      void qc.invalidateQueries({ queryKey: ["drops", id] });
      void qc.invalidateQueries({ queryKey: ["today", id] });
      qc.setQueryData(["drop", id, saved.id], saved);
      if (publish) router.replace({ pathname: "/(business)/share-story", params: { dropId: saved.id! } });
      else router.replace({ pathname: "/(customer)/business/[slug]", params: { slug: business?.slug ?? "", preview: "1" } });
    },
  });

  const setLine = (pid: string, qty: number) => setLines(lines.map((l) => (l.productId === pid ? { ...l, qty } : l)));
  const unit = uk ? "miles" : "km";

  return (
    <Screen
      bottom={
        <View style={{ gap: 8 }}>
          {(save.isError || problem) && <T v="small" tone={save.isError ? "danger" : "ink2"} accessibilityRole={save.isError ? "alert" : undefined} style={{ textAlign: "center" }}>{save.isError ? errorText(save.error) : problem}</T>}
          <Button title={draft ? "Publish drop" : "Save changes"} disabled={!!problem} loading={save.isPending && save.variables} onPress={() => save.mutate(true)} testID="publish-drop" />
          {draft && <T v="caption" tone="ink3" style={{ textAlign: "center" }}>Followers get a notification when you publish</T>}
        </View>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8 }}>
        <IconButton icon={X} label="Close" onPress={() => router.back()} />
        <T v="heading">{editId ? "Edit drop" : "New drop"}</T>
        <LinkText label="Preview" onPress={() => { if (!problem) save.mutate(false); }} />
      </View>

      <Async q={products}>
        {() => editId && !existing.data ? <Async q={existing}>{() => null}</Async> : (
          <View style={{ gap: 16 }}>
            <Field label="Name" value={title} onChangeText={setTitle} placeholder="Friday menu" maxLength={80} />

            <View style={{ flexDirection: "row", gap: 12 }}>
              <PickBox label="Day" icon={CalendarDays} value={dayTitle(day)} onPress={() => setEditing(editing === "day" ? null : "day")} disabled={!draft} />
              <PickBox label="Order cut-off" icon={Clock} value={clock(cutoff)} onPress={() => setEditing(editing === "cutoff" ? null : "cutoff")} />
            </View>
            {editing === "day" && (
              <Chips>{Array.from({ length: 21 }, (_, i) => addDays(today, i)).map((x) => <Chip key={x} label={i18nDay(x, today)} on={day === x} onPress={() => { setDay(x); setEditing(null); }} />)}</Chips>
            )}
            {editing === "cutoff" && (
              <Chips>{TIMES.filter((t) => t <= to).map((t) => <Chip key={t} label={clock(t)} on={cutoff === t} onPress={() => { setCutoff(t); setEditing(null); }} />)}</Chips>
            )}

            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <T v="small" tone="ink2">Items and how many you'll make</T>
              <LinkText label="Add item" onPress={() => setPicking(true)} />
            </View>
            {lines.length === 0 ? (
              <Empty title="No dishes yet" body="Add the dishes on this menu and how many plates of each." action={<Button small kind="secondary" title="Add item" icon={Plus} onPress={() => setPicking(true)} />} />
            ) : (
              <Card style={{ paddingVertical: 4 }}>
                {lines.map((l, i) => (
                  <View key={l.productId} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                    {l.photo ? <Image source={l.photo} style={{ width: 52, height: 52, borderRadius: 10 }} accessibilityIgnoresInvertColors /> : <View style={{ width: 52, height: 52, borderRadius: 10, backgroundColor: colors.surface }} />}
                    <Pressable style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={`Remove ${l.name}`} accessibilityHint="Long press to remove"
                      onLongPress={() => l.sold === 0 && setLines(lines.filter((x) => x.productId !== l.productId))}>
                      <T v="bodyStrong" lines={2}>{l.name}</T>
                      <T v="caption" tone="ink2">{money(l.price, currency)}{l.sold ? ` · ${l.sold} sold` : ""}</T>
                    </Pressable>
                    <Stepper label={`Plates of ${l.name}`} value={l.qty} min={l.sold} max={500} onChange={(v) => setLine(l.productId, v)} />
                  </View>
                ))}
              </Card>
            )}

            <Card style={{ paddingVertical: 4 }}>
              <Row left={<Clock size={20} color={colors.ink} strokeWidth={1.75} />} title="Collection window" sub={`${clock(from)} – ${clock(to)} · ${slotMins}-minute slots`}
                onPress={() => setEditing(editing === "window" ? null : "window")} chevron />
              {editing === "window" && (
                <View style={{ gap: 8, paddingBottom: 12 }}>
                  <T v="caption" tone="ink2">From</T>
                  <Chips>{TIMES.map((t) => <Chip key={t} label={clock(t)} on={from === t} onPress={() => setFrom(t)} />)}</Chips>
                  <T v="caption" tone="ink2">Until</T>
                  <Chips>{TIMES.filter((t) => t > from).map((t) => <Chip key={t} label={clock(t)} on={to === t} onPress={() => setTo(t)} />)}</Chips>
                  {draft && (
                    <>
                      <T v="caption" tone="ink2">Slot length</T>
                      <Chips>{SLOT_LENGTHS.map((m) => <Chip key={m} label={`${m} min`} on={slotMins === m} onPress={() => setSlotMins(m)} />)}</Chips>
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                        <T v="small">Orders per slot</T>
                        <Stepper label="Orders per slot" value={perSlot} min={1} max={50} onChange={setPerSlot} />
                      </View>
                    </>
                  )}
                </View>
              )}
              <View style={{ height: 1, backgroundColor: colors.line }} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Bike size={20} color={colors.ink} strokeWidth={1.75} />
                <View style={{ flex: 1 }}>
                  <Toggle label="Delivery" sub={delivery ? `Within ${radius} ${unit} · ${money(feeMinor || 0, currency)}` : "Collection only"} value={delivery} onChange={setDelivery} disabled={!draft} />
                </View>
              </View>
              {delivery && draft && (
                <View style={{ flexDirection: "row", gap: 12, paddingBottom: 12 }}>
                  <View style={{ flex: 1 }}><Field label={`How far (${unit})`} value={radius} onChangeText={setRadius} keyboardType="decimal-pad" /></View>
                  <View style={{ flex: 1 }}><Field label="Delivery fee" value={fee} onChangeText={setFee} keyboardType="decimal-pad" /></View>
                </View>
              )}
            </Card>
            {!draft && <T v="caption" tone="ink3">This drop is live, so the day and slots are fixed. Change slot caps in Collection and delivery.</T>}
          </View>
        )}
      </Async>

      <Modal visible={picking} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPicking(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg, padding: 20, gap: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <T v="heading">Add a dish</T>
            <IconButton icon={X} label="Close" onPress={() => setPicking(false)} />
          </View>
          <ScrollView contentContainerStyle={{ gap: 4 }}>
            {notAdded.map((x) => (
              <Row key={x.id} title={x.name} sub={money(x.price, currency)}
                left={x.photos?.[0] ? <Image source={x.photos[0]} style={{ width: 44, height: 44, borderRadius: 8 }} accessibilityIgnoresInvertColors /> : undefined}
                onPress={() => { setLines([...lines, { productId: x.id!, name: x.name ?? "", photo: x.photos?.[0], price: x.price ?? 0, qty: 10, sold: 0 }]); setPicking(false); }} />
            ))}
            {notAdded.length === 0 && <Empty title={food.length ? "Every dish is on this drop" : "No dishes yet"} body="Add a dish with its price and photo first." />}
          </ScrollView>
          <Button kind="secondary" title="New dish" icon={Plus} onPress={() => { setPicking(false); router.push({ pathname: "/(business)/product/[id]", params: { id: "new" } }); }} />
        </View>
      </Modal>
    </Screen>
  );
}

function i18nDay(ymd: string, today: string) {
  if (ymd === today) return "Today";
  if (ymd === addDays(today, 1)) return "Tomorrow";
  return dayTitle(ymd);
}

function PickBox({ label, icon: I, value, onPress, disabled }: { label: string; icon: typeof Clock; value: string; onPress: () => void; disabled?: boolean }) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <T v="small" tone="ink2">{label}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
        style={{ height: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, opacity: disabled ? 0.6 : 1 }}>
        <I size={18} color={colors.ink2} strokeWidth={1.75} />
        <T v="body">{value}</T>
      </Pressable>
    </View>
  );
}

