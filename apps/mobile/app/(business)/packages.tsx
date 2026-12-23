import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, View } from "react-native";
import { Info, Package, X } from "lucide-react-native";
import { money } from "@plug/api-client";
import { TabTitle, errorText } from "@/components/biz";
import { Async, Button, Card, Chip, Chips, Empty, Field, Header, IconButton, Note, Screen, Stat, Stepper, T, Toggle, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Pack = Schemas["PromotionServicePackageView"];
type Plan = Schemas["PromotionServicePlanView"];
type Includes = { serviceIds?: string[]; sessionsPerInterval?: number; discountPercent?: number };
const VALID = [{ days: 60, label: "2 months" }, { days: 120, label: "4 months" }, { days: 180, label: "6 months" }, { days: 365, label: "1 year" }];
const perMonth = (pl: Plan) => (pl.interval === "week" ? ((pl.price ?? 0) * 52) / 12 : pl.price ?? 0);

/** B40 Packages and memberships: prepaid session packs and plans that renew each week or month. */
export default function Packages() {
  const { id, p, currency, food } = useBiz();
  const packs = useQuery({ queryKey: ["packages", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/packages", { params: p() })) });
  const plans = useQuery({ queryKey: ["plans", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/membership-plans", { params: p() })) });
  const services = useQuery({ queryKey: ["services", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/services", { params: p() })), enabled: !food });
  const [pack, setPack] = useState<Pack | "new" | null>(null);
  const [plan, setPlan] = useState<Plan | "new" | null>(null);

  const add = () => food ? setPlan("new") : Alert.alert("New", undefined, [
    { text: "Session pack", onPress: () => setPack("new") },
    { text: "Membership", onPress: () => setPlan("new") },
    { text: "Cancel", style: "cancel" },
  ]);
  const allPlans = plans.data ?? [];
  const members = allPlans.reduce((s, pl) => s + (pl.members ?? 0), 0);
  const monthly = allPlans.reduce((s, pl) => s + perMonth(pl) * (pl.members ?? 0), 0);
  const both = { ...packs, data: packs.data && plans.data ? { packs: packs.data, plans: plans.data } : undefined, isLoading: packs.isLoading || plans.isLoading, isError: packs.isError || plans.isError, refetch: () => { void packs.refetch(); void plans.refetch(); } };

  return (
    <Screen>
      <Header />
      <TabTitle title="Packages" onAdd={add} addLabel="New package or membership" />
      <Async q={both} empty={(d) => (d.packs.length + d.plans.length ? null : <Empty icon={Package} title="Nothing yet" body={food ? "A weekly meal plan lets regulars pay once and get lunch every day." : "Sell a pack of sessions up front, or a monthly membership that renews itself."} action={<Button small title="Create one" onPress={add} />} />)}>
        {(d) => (
          <Card style={{ paddingVertical: 4 }}>
            {d.packs.map((x, i) => (
              <Pressable key={x.id} accessibilityRole="button" onPress={() => setPack(x)} style={{ flexDirection: "row", paddingVertical: 12, gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line, opacity: x.active === false ? 0.5 : 1 }}>
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">{x.name}</T>
                  <T v="caption" tone="ink2">{x.sessions} × {x.serviceName ?? "session"} · valid {Math.round((x.validDays ?? 0) / 30)} months{x.saving ? ` · save ${money(x.saving, currency)}` : ""}</T>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <T v="bodyStrong">{money(x.price, currency)}</T>
                  <T v="caption" tone="ink3">{x.sold ?? 0} sold</T>
                </View>
              </Pressable>
            ))}
            {d.plans.map((x, i) => {
              const inc = (x.includes ?? {}) as Includes;
              const sub = [inc.sessionsPerInterval ? `${inc.sessionsPerInterval} ${food ? "meals" : "sessions"} a ${x.interval}` : null, inc.discountPercent ? `${inc.discountPercent}% off everything` : null, "cancel anytime"].filter(Boolean).join(" · ");
              return (
                <Pressable key={x.id} accessibilityRole="button" onPress={() => setPlan(x)} style={{ flexDirection: "row", paddingVertical: 12, gap: 12, borderTopWidth: i || d.packs.length ? 1 : 0, borderTopColor: colors.line, opacity: x.active === false ? 0.5 : 1 }}>
                  <View style={{ flex: 1 }}>
                    <T v="bodyStrong">{x.name}</T>
                    <T v="caption" tone="ink2">{x.description || sub}</T>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <T v="bodyStrong">{money(x.price, currency)}/{x.interval === "week" ? "wk" : "mo"}</T>
                    <T v="caption" tone="ink3">{x.members ?? 0} {x.members === 1 ? "member" : "members"}</T>
                  </View>
                </Pressable>
              );
            })}
          </Card>
        )}
      </Async>
      {allPlans.length > 0 && (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><Stat label="Members" value={String(members)} /></View>
          <View style={{ flex: 1 }}><Stat label="Monthly income" value={money(Math.round(monthly), currency)} /></View>
        </View>
      )}
      <Note icon={Info}>Members pay automatically each {food ? "week or month" : "month"}. They can pause or cancel a membership any time.</Note>
      <PackSheet value={pack} services={services.data ?? []} onClose={() => setPack(null)} />
      <PlanSheet value={plan} services={services.data ?? []} onClose={() => setPlan(null)} />
    </Screen>
  );
}

function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <T v="heading">{title}</T>
          <IconButton icon={X} label="Close" onPress={onClose} />
        </View>
        {children}
      </ScrollView>
    </Modal>
  );
}

type Service = Schemas["CatalogServiceServiceView"];

function PackSheet({ value, services, onClose }: { value: Pack | "new" | null; services: Service[]; onClose: () => void }) {
  const qc = useQueryClient();
  const { id, p, currency } = useBiz();
  const existing = value && value !== "new" ? value : null;
  const [name, setName] = useState("");
  const [serviceId, setServiceId] = useState<string>();
  const [sessions, setSessions] = useState(10);
  const [price, setPrice] = useState("");
  const [validDays, setValidDays] = useState(120);
  const [active, setActive] = useState(true);
  useEffect(() => {
    if (!value) return;
    setName(existing?.name ?? ""); setServiceId(existing?.serviceId ?? services[0]?.id); setSessions(existing?.sessions ?? 10);
    setPrice(existing ? ((existing.price ?? 0) / 100).toFixed(2) : ""); setValidDays(existing?.validDays ?? 120); setActive(existing?.active !== false);
  }, [value]);
  const single = services.find((s) => s.id === serviceId)?.price ?? 0;
  const priceMinor = Math.round(Number(price) * 100);
  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), serviceId, sessions, price: priceMinor, validDays, active };
      return existing ? unwrap(api.PATCH("/v1/business/{businessId}/packages/{id}", { params: p({ id: existing.id! }), body })) : unwrap(api.POST("/v1/business/{businessId}/packages", { params: p(), body }));
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["packages", id] }); onClose(); },
  });
  return (
    <Sheet open={!!value} title={existing ? "Edit session pack" : "New session pack"} onClose={onClose}>
      <Field label="Name" value={name} onChangeText={setName} placeholder="10-session pack" maxLength={60} />
      <T v="small" tone="ink2">For</T>
      <Chips>{services.filter((s) => s.active !== false).map((s) => <Chip key={s.id} label={s.name ?? ""} on={serviceId === s.id} onPress={() => setServiceId(s.id)} />)}</Chips>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <T v="small">Sessions</T>
        <Stepper label="Sessions" value={sessions} min={2} max={50} onChange={setSessions} />
      </View>
      <Field label="Price for the pack" value={price} onChangeText={(v) => setPrice(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad"
        hint={single ? `Separately ${money(single * sessions, currency)}${priceMinor && priceMinor < single * sessions ? ` · ${money(Math.round(priceMinor / sessions), currency)} a session` : ""}` : undefined} />
      <T v="small" tone="ink2">Use within</T>
      <Chips>{VALID.map((v) => <Chip key={v.days} label={v.label} on={validDays === v.days} onPress={() => setValidDays(v.days)} />)}</Chips>
      <Toggle label="On sale" value={active} onChange={setActive} />
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
      <Button title="Save pack" disabled={!name.trim() || !serviceId || !(priceMinor > 0)} loading={save.isPending} onPress={() => save.mutate()} />
    </Sheet>
  );
}

function PlanSheet({ value, services, onClose }: { value: Plan | "new" | null; services: Service[]; onClose: () => void }) {
  const qc = useQueryClient();
  const { id, p, food, business } = useBiz();
  const existing = value && value !== "new" ? value : null;
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [interval, setInterval] = useState<"week" | "month">("month");
  const [price, setPrice] = useState("");
  const [count, setCount] = useState(4);
  const [covered, setCovered] = useState<string[]>([]);
  const [discount, setDiscount] = useState(0);
  const [active, setActive] = useState(true);
  useEffect(() => {
    if (!value) return;
    const inc = (existing?.includes ?? {}) as Includes;
    setName(existing?.name ?? ""); setDescription(existing?.description ?? ""); setInterval((existing?.interval as "week" | "month") ?? (food ? "week" : "month"));
    setPrice(existing ? ((existing.price ?? 0) / 100).toFixed(2) : ""); setCount(inc.sessionsPerInterval ?? 4); setCovered(inc.serviceIds ?? []);
    setDiscount(inc.discountPercent ?? 0); setActive(existing?.active !== false);
  }, [value]);
  const priceMinor = Math.round(Number(price) * 100);
  const save = useMutation({
    mutationFn: () => {
      const includes: Includes = food ? { sessionsPerInterval: count } : { serviceIds: covered, sessionsPerInterval: covered.length ? count : 0, discountPercent: discount };
      const body = { name: name.trim(), description: description.trim() || undefined, interval, price: priceMinor, includes: includes as never, active };
      return existing ? unwrap(api.PATCH("/v1/business/{businessId}/membership-plans/{id}", { params: p({ id: existing.id! }), body })) : unwrap(api.POST("/v1/business/{businessId}/membership-plans", { params: p(), body }));
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["plans", id] }); onClose(); },
  });
  return (
    <Sheet open={!!value} title={existing ? "Edit membership" : food ? "New meal plan" : "New membership"} onClose={onClose}>
      {!business?.pro && (
        <Note icon={Info}>Memberships come with Kerbstall Pro, because they take card payments every {interval}.</Note>
      )}
      {!business?.pro && <Button kind="secondary" title="See Kerbstall Pro" onPress={() => { onClose(); router.push("/(business)/plan"); }} />}
      <Field label="Name" value={name} onChangeText={setName} placeholder={food ? "Weekly meal plan" : "Monthly membership"} maxLength={60} />
      <Field label="What they get" value={description} onChangeText={setDescription} placeholder={food ? "5 lunches, Monday to Friday" : "4 sessions a month"} maxLength={200} />
      <Chips>
        <Chip label="Every week" on={interval === "week"} onPress={() => setInterval("week")} />
        <Chip label="Every month" on={interval === "month"} onPress={() => setInterval("month")} />
      </Chips>
      <Field label={`Price each ${interval}`} value={price} onChangeText={(v) => setPrice(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
      {!food && (
        <>
          <T v="small" tone="ink2">Sessions included</T>
          <Chips>{services.filter((s) => s.active !== false).map((s) => <Chip key={s.id} label={s.name ?? ""} on={covered.includes(s.id!)} onPress={() => setCovered(covered.includes(s.id!) ? covered.filter((x) => x !== s.id) : [...covered, s.id!])} />)}</Chips>
        </>
      )}
      {(food || covered.length > 0) && (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T v="small">{food ? "Meals" : "Sessions"} a {interval}</T>
          <Stepper label={`${food ? "Meals" : "Sessions"} each ${interval}`} value={count} min={1} max={31} onChange={setCount} />
        </View>
      )}
      {!food && (
        <>
          <T v="small" tone="ink2">Members' discount on everything else</T>
          <Chips>{[0, 5, 10, 15, 20].map((d) => <Chip key={d} label={d ? `${d}%` : "None"} on={discount === d} onPress={() => setDiscount(d)} />)}</Chips>
        </>
      )}
      <Toggle label="Open to new members" value={active} onChange={setActive} />
      {existing && (existing.members ?? 0) > 0 && <T v="caption" tone="ink3">A new price applies to new members. Current members keep theirs.</T>}
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
      <Button title="Save" disabled={!business?.pro || !name.trim() || !(priceMinor > 0) || (!food && !covered.length && !discount)} loading={save.isPending} onPress={() => save.mutate()} />
    </Sheet>
  );
}
