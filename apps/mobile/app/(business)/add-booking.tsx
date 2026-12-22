import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { money, toE164, when } from "@plug/api-client";
import { errorText } from "@/components/biz";
import { SlotPicker } from "@/components/SlotPicker";
import { Avatar, Button, Chip, Chips, Field, Header, List, ListSkeleton, Row, Screen, Section, Stepper, T, Toggle } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type ClientRow = Schemas["ClientServiceClientRow"];

/** Who it is for: pick an existing client or type a name and number. Shared by bookings and orders. */
function WhoFor({ value, onChange }: { value: { client?: ClientRow; name: string; phone: string }; onChange: (v: { client?: ClientRow; name: string; phone: string }) => void }) {
  const { id, p } = useBiz();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const found = useQuery({
    queryKey: ["clients", id, "all", debounced],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/clients", { params: { ...p(), query: { filter: "all", q: debounced } } })),
    enabled: debounced.length >= 2 && !value.client,
  });
  if (value.client) {
    return <List><Row left={<Avatar name={value.client.name} />} title={value.client.name ?? ""} sub={value.client.phone} right={<Button small kind="secondary" title="Change" onPress={() => onChange({ name: "", phone: "" })} />} /></List>;
  }
  return (
    <View style={{ gap: 10 }}>
      <Field label="Find a client" value={q} onChangeText={setQ} placeholder="Name or phone" autoCorrect={false} />
      {(found.data?.clients?.length ?? 0) > 0 && (
        <List>{found.data!.clients!.slice(0, 5).map((c) => <Row key={c.id} left={<Avatar name={c.name} size={36} />} title={c.name ?? ""} sub={c.phone} onPress={() => onChange({ client: c, name: c.name ?? "", phone: c.phone ?? "" })} />)}</List>
      )}
      <T v="small" tone="ink2">Or someone new</T>
      <Field label="Name" value={value.name} onChangeText={(name) => onChange({ ...value, name })} autoCapitalize="words" />
      <Field label="Mobile (for reminders)" value={value.phone} onChangeText={(phone) => onChange({ ...value, phone })} keyboardType="phone-pad" />
    </View>
  );
}

/** Add a booking by hand (B14 "+", B12) or, for food sellers, an order taken in person or by phone (B27 "+"). */
export default function AddBooking() {
  const { food } = useBiz();
  return food ? <AddOrder /> : <AddAppointment />;
}

/** Starts with the client chosen when opened from their profile (B34 "Book again"). */
function useStartingClient(setWho: (v: { client?: ClientRow; name: string; phone: string }) => void) {
  const { clientId } = useLocalSearchParams<{ clientId?: string }>();
  const { p } = useBiz();
  useEffect(() => {
    if (!clientId) return;
    let live = true;
    void api.GET("/v1/business/{businessId}/clients/{clientId}", { params: p({ clientId }) }).then(({ data: c }) => {
      if (live && c) setWho({ client: { id: c.id, customerId: c.customerId, name: c.name, phone: c.phone, initials: c.initials }, name: c.name ?? "", phone: c.phone ?? "" });
    });
    return () => { live = false; };
  }, [clientId]);
}

function AddAppointment() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const qc = useQueryClient();
  const { id, p, timezone, staffId, business, can } = useBiz();
  const [who, setWho] = useState<{ client?: ClientRow; name: string; phone: string }>({ name: "", phone: "" });
  useStartingClient(setWho);
  const [serviceId, setServiceId] = useState<string>();
  const [staff, setStaff] = useState<string | undefined>(can("all_bookings") ? undefined : staffId);
  const [day, setDay] = useState<string | undefined>(date);
  const [slot, setSlot] = useState<string>();
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState("");
  const services = useQuery({ queryKey: ["services", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/services", { params: p() })) });
  const team = useQuery({ queryKey: ["staff", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/staff", { params: p() })), enabled: can("all_bookings") });
  const service = services.data?.find((s) => s.id === serviceId);
  const chosenStaff = staff ?? staffId;
  const avail = useQuery({
    queryKey: ["availability", serviceId, chosenStaff, "manual"],
    queryFn: () => unwrap(api.GET("/v1/businesses/{businessId}/availability", { params: { path: { businessId: id }, query: { serviceId: serviceId!, staffId: chosenStaff, from: date ?? new Date().toISOString().slice(0, 10), days: 28 } } })),
    enabled: !!serviceId,
  });
  const e164 = who.phone ? toE164(who.phone, business?.country ?? "GB") : null;
  const save = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/bookings", { params: p(), body: {
      serviceId: serviceId!, staffId: chosenStaff!, start: slot!,
      customerId: who.client?.customerId,
      guestName: who.client?.customerId ? undefined : who.name.trim(),
      guestPhone: who.client?.customerId ? undefined : e164 ?? undefined,
      price: price ? Math.round(parseFloat(price) * 100) : undefined,
      notes: notes.trim() || undefined,
    } })),
    onSuccess: (b) => { for (const k of ["today", "calendar", "clients"]) void qc.invalidateQueries({ queryKey: [k, id] }); router.replace({ pathname: "/(business)/appointment/[id]", params: { id: b.id! } }); },
  });
  const ready = !!serviceId && !!chosenStaff && !!slot && (!!who.client || (!!who.name.trim() && (!who.phone || !!e164)));

  return (
    <Screen bottom={<Button testID="save-booking" title={slot ? `Book ${when(slot, timezone)}` : "Add booking"} disabled={!ready} loading={save.isPending} onPress={() => save.mutate()} />}>
      <Header title="Add a booking" />
      <Section title="Client"><WhoFor value={who} onChange={setWho} /></Section>
      <Section title="Service">
        {services.isLoading ? <ListSkeleton rows={2} /> : (
          <Chips>{(services.data ?? []).filter((s) => s.active !== false).map((s) => <Chip key={s.id} label={s.name ?? ""} on={serviceId === s.id} onPress={() => { setServiceId(s.id); setSlot(undefined); }} />)}</Chips>
        )}
      </Section>
      {can("all_bookings") && (team.data?.length ?? 0) > 1 && (
        <Section title="With">
          <Chips>{team.data!.filter((s) => s.active !== false).map((s) => <Chip key={s.id} label={s.displayName ?? ""} on={chosenStaff === s.id} onPress={() => { setStaff(s.id); setSlot(undefined); }} />)}</Chips>
        </Section>
      )}
      {serviceId && (
        <Section title="When">
          {avail.isLoading ? <ListSkeleton rows={2} /> : <SlotPicker days={avail.data?.days ?? []} tz={timezone} day={day} onDay={setDay} value={slot} onPick={(s) => setSlot(s.start)} />}
        </Section>
      )}
      <Field label="Price" value={price} onChangeText={(v) => setPrice(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" placeholder={service ? (service.price! / 100).toFixed(2) : undefined} hint="Leave empty to use the service price. Paid in person." />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
    </Screen>
  );
}

function AddOrder() {
  const qc = useQueryClient();
  const { id, p, business, currency, timezone } = useBiz();
  const [who, setWho] = useState<{ client?: ClientRow; name: string; phone: string }>({ name: "", phone: "" });
  useStartingClient(setWho);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [paid, setPaid] = useState(true);
  const [slotId, setSlotId] = useState<string>();
  const [notes, setNotes] = useState("");
  const drops = useQuery({ queryKey: ["drops", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/drops", { params: p() })) });
  const drop = (drops.data ?? []).find((d) => d.status === "live");
  const products = useQuery({ queryKey: ["products", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/products", { params: p() })), enabled: !!drops.data && !drop });
  const items = drop
    ? (drop.items ?? []).map((i) => ({ productId: i.productId!, name: i.name ?? "", price: i.price ?? 0, left: i.qtyLeft ?? 0 }))
    : (products.data ?? []).filter((x) => x.active !== false).map((x) => ({ productId: x.id!, name: x.name ?? "", price: x.price ?? 0, left: 999 }));
  const total = items.reduce((n, i) => n + (qty[i.productId] ?? 0) * i.price, 0);
  const e164 = who.phone ? toE164(who.phone, business?.country ?? "GB") : null;
  const save = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/orders", { params: p(), body: {
      lines: Object.entries(qty).filter(([, n]) => n > 0).map(([productId, n]) => ({ productId, qty: n })),
      dropId: drop?.id, slotId,
      customerId: who.client?.customerId,
      guestName: who.client?.customerId ? undefined : who.name.trim() || undefined,
      guestPhone: who.client?.customerId ? undefined : e164 ?? undefined,
      paidInCash: paid, notes: notes.trim() || undefined,
    } })),
    onSuccess: (o) => { for (const k of ["board", "drops", "stock"]) void qc.invalidateQueries({ queryKey: [k, id] }); router.replace({ pathname: "/(business)/order/[id]", params: { id: o.id! } }); },
  });
  const slots = (drop?.slots ?? []).filter((s) => !s.full);
  const ready = total > 0 && (!!who.client || !!who.name.trim()) && (!who.phone || !!e164) && (!drop || !slots.length || !!slotId);

  return (
    <Screen bottom={<Button testID="save-order" title={`Add order · ${money(total, currency)}`} disabled={!ready} loading={save.isPending} onPress={() => save.mutate()} />}>
      <Header title="Add an order" />
      <Section title="Customer"><WhoFor value={who} onChange={setWho} /></Section>
      <Section title={drop ? drop.title ?? "Menu" : "Items"}>
        <List>
          {items.map((i) => (
            <Row key={i.productId} title={i.name} sub={`${money(i.price, currency)}${drop ? ` · ${i.left} left` : ""}`}
              right={<Stepper label={i.name} value={qty[i.productId] ?? 0} max={i.left} onChange={(n) => setQty({ ...qty, [i.productId]: n })} />} />
          ))}
        </List>
      </Section>
      {slots.length > 0 && (
        <Section title="Collection time">
          <Chips>{slots.map((s) => <Chip key={s.id} label={new Date(s.start!).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", timeZone: timezone })} on={slotId === s.id} onPress={() => setSlotId(s.id)} />)}</Chips>
        </Section>
      )}
      <Toggle label="Paid in cash" sub="Off: they pay when they collect" value={paid} onChange={setPaid} />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
    </Screen>
  );
}
