import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, View } from "react-native";
import { Layers, Plus, X } from "lucide-react-native";
import { duration, money } from "@plug/api-client";
import { errorText } from "@/components/biz";
import { Async, Button, Card, Chip, Chips, Empty, Field, Header, IconButton, Screen, Segmented, Stepper, T, Toggle, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Bundle = Schemas["CatalogServiceBundleView"];
type Addon = Schemas["CatalogServiceAddonView"];
type Item = { type: "service" | "product"; id: string; qty: number };
type Thing = { type: "service" | "product"; id: string; name: string; price: number; photo?: string; minutes?: number };

/** Services and products the business sells, in one list for picking. */
function useThings() {
  const { id, p, food } = useBiz();
  const services = useQuery({ queryKey: ["services", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/services", { params: p() })), enabled: !food });
  const products = useQuery({ queryKey: ["products", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/products", { params: p() })) });
  const things: Thing[] = [
    ...(services.data ?? []).filter((s) => s.active !== false).map((s) => ({ type: "service" as const, id: s.id!, name: s.name ?? "", price: s.price ?? 0, photo: s.photos?.[0], minutes: s.durationMin })),
    ...(products.data ?? []).filter((x) => x.active !== false).map((x) => ({ type: "product" as const, id: x.id!, name: x.name ?? "", price: x.price ?? 0, photo: x.photos?.[0] })),
  ];
  return { things, loading: services.isLoading || products.isLoading };
}

/** B39 Bundles and add-ons: things sold together for less, and extras offered at checkout. */
export default function Bundles() {
  const [tab, setTab] = useState<"bundles" | "addons">("bundles");
  const [editBundle, setEditBundle] = useState<Bundle | "new" | null>(null);
  const [editAddon, setEditAddon] = useState<Addon | "new" | null>(null);
  const { id, p, currency } = useBiz();
  const { things } = useThings();
  const bundles = useQuery({ queryKey: ["bundles", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/bundles", { params: p() })) });
  const addons = useQuery({ queryKey: ["addons", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/addons", { params: p() })) });
  const nameOf = (tid: string) => things.find((t) => t.id === tid)?.name;

  const addonsList = (
    <Async q={addons} empty={(d) => (d.length ? null : <Empty title="No add-ons" body="Extras people can add when they book or order, like hair supplied or extra chicken." />)}>
      {(d) => (
        <Card style={{ paddingVertical: 4 }}>
          {d.map((a, i) => {
            const on = [...(a.serviceIds ?? []), ...(a.productIds ?? [])].map(nameOf).filter(Boolean);
            return (
              <Pressable key={a.id} accessibilityRole="button" onPress={() => setEditAddon(a)} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line, opacity: a.active === false ? 0.5 : 1 }}>
                <T v="bodyStrong">{a.name}</T>
                <T v="caption" tone="ink2">+{money(a.price, currency)}{a.durationMin ? ` · +${duration(a.durationMin)}` : ""}{on.length ? ` · ${on.join(", ")}` : " · everything"}{a.active === false ? " · off" : ""}</T>
              </Pressable>
            );
          })}
        </Card>
      )}
    </Async>
  );

  return (
    <Screen>
      <Header title="Bundles & add-ons" />
      <Segmented options={[{ key: "bundles", label: "Bundles" }, { key: "addons", label: "Add-ons" }]} value={tab} onChange={setTab} />
      {tab === "bundles" ? (
        <>
          <Async q={bundles} empty={(d) => (d.length ? null : <Empty icon={Layers} title="No bundles yet" body="Put things together for a little less, like a cut and beard trim, or a plate and a drink." />)}>
            {(d) => (
              <Card style={{ paddingVertical: 4 }}>
                {d.map((b, i) => {
                  const first = ((b.items ?? []) as unknown as Item[]).map((it) => things.find((t) => t.id === it.id)).find((t) => t?.photo);
                  return (
                    <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`${b.name}, ${money(b.price, currency)}`} onPress={() => setEditBundle(b)}
                      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line, opacity: b.active === false ? 0.5 : 1 }}>
                      {first?.photo ? <Image source={first.photo} style={{ width: 44, height: 44, borderRadius: 10 }} accessibilityIgnoresInvertColors /> : <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: colors.surface }} />}
                      <View style={{ flex: 1 }}>
                        <T v="bodyStrong">{b.name}</T>
                        <T v="caption" tone="ink2">{[b.description, b.saving ? `save ${money(b.saving, currency)}` : null, b.active === false ? "off" : null].filter(Boolean).join(" · ")}</T>
                      </View>
                      <T v="bodyStrong">{money(b.price, currency)}</T>
                    </Pressable>
                  );
                })}
              </Card>
            )}
          </Async>
          <Button kind="secondary" icon={Plus} title="New bundle" onPress={() => setEditBundle("new")} />
          <T v="caption" tone="ink3" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>Add-ons shown at checkout</T>
          {addonsList}
        </>
      ) : (
        <>
          {addonsList}
          <Button kind="secondary" icon={Plus} title="New add-on" onPress={() => setEditAddon("new")} />
        </>
      )}
      <BundleSheet value={editBundle} things={things} onClose={() => setEditBundle(null)} />
      <AddonSheet value={editAddon} things={things} onClose={() => setEditAddon(null)} />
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

function BundleSheet({ value, things, onClose }: { value: Bundle | "new" | null; things: Thing[]; onClose: () => void }) {
  const qc = useQueryClient();
  const { id, p, currency } = useBiz();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [price, setPrice] = useState("");
  const [active, setActive] = useState(true);
  const existing = value && value !== "new" ? value : null;
  useEffect(() => {
    if (!value) return;
    setName(existing?.name ?? ""); setDescription(existing?.description ?? "");
    setItems(((existing?.items ?? []) as unknown as Item[]).map((i) => ({ ...i, qty: i.qty ?? 1 })));
    setPrice(existing ? ((existing.price ?? 0) / 100).toFixed(2) : ""); setActive(existing?.active !== false);
  }, [value]);

  const list = items.reduce((s, i) => s + (things.find((t) => t.id === i.id)?.price ?? 0) * i.qty, 0);
  const priceMinor = Math.round(Number(price) * 100);
  const done = () => { void qc.invalidateQueries({ queryKey: ["bundles", id] }); onClose(); };
  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), description: description.trim() || undefined, items: items as never, price: priceMinor, active };
      return existing ? unwrap(api.PATCH("/v1/business/{businessId}/bundles/{bundleId}", { params: p({ bundleId: existing.id! }), body })) : unwrap(api.POST("/v1/business/{businessId}/bundles", { params: p(), body }));
    },
    onSuccess: done,
  });
  const remove = useMutation({ mutationFn: () => unwrap(api.DELETE("/v1/business/{businessId}/bundles/{bundleId}", { params: p({ bundleId: existing!.id! }) })), onSuccess: done });
  const toggle = (t: Thing) => setItems(items.some((i) => i.id === t.id) ? items.filter((i) => i.id !== t.id) : [...items, { type: t.type, id: t.id, qty: 1 }]);

  return (
    <Sheet open={!!value} title={existing ? "Edit bundle" : "New bundle"} onClose={onClose}>
      <Field label="Name" value={name} onChangeText={setName} placeholder="Cut + beard trim" maxLength={80} />
      <Field label="Description" value={description} onChangeText={setDescription} placeholder="Optional" maxLength={200} />
      <T v="small" tone="ink2">What's in it</T>
      <Chips>{things.map((t) => <Chip key={t.id} label={t.name} on={items.some((i) => i.id === t.id)} onPress={() => toggle(t)} />)}</Chips>
      {items.filter((i) => i.type === "product").map((i) => (
        <View key={i.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T v="small">{things.find((t) => t.id === i.id)?.name}</T>
          <Stepper label="How many" value={i.qty} min={1} max={20} onChange={(q) => setItems(items.map((x) => (x.id === i.id ? { ...x, qty: q } : x)))} />
        </View>
      ))}
      <Field label="Bundle price" value={price} onChangeText={(v) => setPrice(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad"
        hint={list ? `Separately ${money(list, currency)}${priceMinor && priceMinor < list ? ` · they save ${money(list - priceMinor, currency)}` : ""}` : undefined}
        error={priceMinor > list && list > 0 ? "The bundle should cost less than buying them separately." : null} />
      <Toggle label="On sale" value={active} onChange={setActive} />
      {(save.isError || remove.isError) && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error ?? remove.error)}</T>}
      <Button title="Save bundle" disabled={!name.trim() || items.length < 2 || !(priceMinor > 0) || priceMinor > list} loading={save.isPending} onPress={() => save.mutate()} />
      {existing && <Button kind="danger" title="Delete bundle" loading={remove.isPending} onPress={() => Alert.alert("Delete this bundle?", undefined, [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => remove.mutate() }])} />}
    </Sheet>
  );
}

function AddonSheet({ value, things, onClose }: { value: Addon | "new" | null; things: Thing[]; onClose: () => void }) {
  const qc = useQueryClient();
  const { id, p, food } = useBiz();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [minutes, setMinutes] = useState(0);
  const [on, setOn] = useState<string[]>([]);
  const [active, setActive] = useState(true);
  const existing = value && value !== "new" ? value : null;
  useEffect(() => {
    if (!value) return;
    setName(existing?.name ?? ""); setPrice(existing ? ((existing.price ?? 0) / 100).toFixed(2) : "");
    setMinutes(existing?.durationMin ?? 0); setOn([...(existing?.serviceIds ?? []), ...(existing?.productIds ?? [])]); setActive(existing?.active !== false);
  }, [value]);

  const done = () => { void qc.invalidateQueries({ queryKey: ["addons", id] }); onClose(); };
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: name.trim(), price: Math.round(Number(price) * 100), durationMin: minutes || undefined, active,
        serviceIds: on.filter((x) => things.find((t) => t.id === x)?.type === "service"),
        productIds: on.filter((x) => things.find((t) => t.id === x)?.type === "product"),
      };
      return existing ? unwrap(api.PATCH("/v1/business/{businessId}/addons/{addonId}", { params: p({ addonId: existing.id! }), body })) : unwrap(api.POST("/v1/business/{businessId}/addons", { params: p(), body }));
    },
    onSuccess: done,
  });
  const remove = useMutation({ mutationFn: () => unwrap(api.DELETE("/v1/business/{businessId}/addons/{addonId}", { params: p({ addonId: existing!.id! }) })), onSuccess: done });

  return (
    <Sheet open={!!value} title={existing ? "Edit add-on" : "New add-on"} onClose={onClose}>
      <Field label="Name" value={name} onChangeText={setName} placeholder={food ? "Extra chicken" : "Hair supplied"} maxLength={60} />
      <Field label="Extra cost" value={price} onChangeText={(v) => setPrice(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
      {!food && (
        <>
          <T v="small" tone="ink2">Extra time</T>
          <Chips>{[0, 5, 10, 15, 30, 45, 60, 90].map((m) => <Chip key={m} label={m ? duration(m) : "None"} on={minutes === m} onPress={() => setMinutes(m)} />)}</Chips>
        </>
      )}
      <T v="small" tone="ink2">Offer it with</T>
      <Chips>{things.map((t) => <Chip key={t.id} label={t.name} on={on.includes(t.id)} onPress={() => setOn(on.includes(t.id) ? on.filter((x) => x !== t.id) : [...on, t.id])} />)}</Chips>
      <T v="caption" tone="ink3">{on.length ? "Shown only with these." : "Nothing picked: shown with everything."}</T>
      <Toggle label="On" value={active} onChange={setActive} />
      {(save.isError || remove.isError) && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error ?? remove.error)}</T>}
      <Button title="Save add-on" disabled={!name.trim() || !(Number(price) >= 0) || price === ""} loading={save.isPending} onPress={() => save.mutate()} />
      {existing && <Button kind="danger" title="Delete add-on" loading={remove.isPending} onPress={() => Alert.alert("Delete this add-on?", undefined, [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => remove.mutate() }])} />}
    </Sheet>
  );
}
