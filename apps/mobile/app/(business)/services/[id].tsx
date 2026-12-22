import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { Plus, X } from "lucide-react-native";
import { money } from "@plug/api-client";
import { errorText, showError } from "@/components/biz";
import { Button, Chip, Chips, Field, Header, LinkText, List, Photo, Row, Screen, Section, T, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { pickAndUpload } from "@/lib/upload";

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360];
const BUFFERS = [0, 10, 15, 30];
const hrs = (m: number) => (m < 60 ? `${m}m` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`);

/** B17 Edit service: photos, name, price, length, description, deposit, and add-ons offered with it. */
export default function EditService() {
  const { id: serviceId } = useLocalSearchParams<{ id: string }>();
  const isNew = serviceId === "new";
  const qc = useQueryClient();
  const { id, p, currency, business } = useBiz();
  const services = useQuery({ queryKey: ["services", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/services", { params: p() })) });
  const addons = useQuery({ queryKey: ["addons", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/addons", { params: p() })) });
  const s = services.data?.find((x) => x.id === serviceId);

  const [photos, setPhotos] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [priceFrom, setPriceFrom] = useState(false);
  const [mins, setMins] = useState(60);
  const [buffer, setBuffer] = useState(0);
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string | undefined>(business?.categories?.[0]);
  const [deposit, setDeposit] = useState(false);
  const [depositType, setDepositType] = useState<"percent" | "fixed">("fixed");
  const [depositValue, setDepositValue] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded || !s) return;
    setLoaded(true);
    setPhotos(s.photos ?? []); setName(s.name ?? ""); setPrice(s.price ? (s.price / 100).toFixed(2) : ""); setPriceFrom(!!s.priceFrom);
    setMins(s.durationMin ?? 60); setBuffer(s.bufferMin ?? 0); setDescription(s.description ?? ""); setCategory(s.category ?? business?.categories?.[0]);
    const t = s.depositType === "percent" ? "percent" : "fixed";
    setDeposit(!!s.depositValue && s.depositType !== "none"); setDepositType(t);
    setDepositValue(s.depositValue ? (t === "percent" ? String(s.depositValue) : (s.depositValue / 100).toFixed(2)) : "");
  }, [s, loaded, business]);

  const body = () => ({
    name: name.trim(), price: Math.round((parseFloat(price) || 0) * 100), priceFrom, durationMin: mins, bufferMin: buffer,
    description: description.trim(), photos, category,
    depositType: deposit ? depositType : "none",
    depositValue: deposit ? (depositType === "percent" ? Math.min(100, parseInt(depositValue, 10) || 0) : Math.round((parseFloat(depositValue) || 0) * 100)) : 0,
  });
  const save = useMutation({
    mutationFn: () => (isNew
      ? unwrap(api.POST("/v1/business/{businessId}/services", { params: p(), body: body() }))
      : unwrap(api.PATCH("/v1/business/{businessId}/services/{serviceId}", { params: p({ serviceId }), body: body() }))),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["services", id] }); router.back(); },
  });
  const remove = useMutation({
    mutationFn: () => api.DELETE("/v1/business/{businessId}/services/{serviceId}", { params: p({ serviceId }) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["services", id] }); router.back(); },
    onError: showError,
  });
  const describe = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/assistant/describe", { params: p(), body: { kind: "service", id: isNew ? undefined : serviceId, notes: [name, description].filter(Boolean).join(". ") } })),
    onSuccess: (a) => a.text && setDescription(a.text),
    onError: showError,
  });
  const linkAddon = useMutation({
    mutationFn: ({ addonId, serviceIds }: { addonId: string; serviceIds: string[] }) => unwrap(api.PATCH("/v1/business/{businessId}/addons/{addonId}", { params: p({ addonId }), body: { serviceIds } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["addons", id] }),
    onError: showError,
  });

  const addPhoto = async () => {
    try { const up = await pickAndUpload("service_photo"); if (up) setPhotos([...photos, up.url].slice(0, 8)); } catch (e) { showError(e); }
  };
  const pr = Math.round((parseFloat(price) || 0) * 100);
  const depositMinor = deposit ? (depositType === "percent" ? Math.round((pr * (parseInt(depositValue, 10) || 0)) / 100) : Math.round((parseFloat(depositValue) || 0) * 100)) : 0;

  return (
    <Screen bottom={<Button testID="save-service" title={isNew ? "Add service" : "Save"} disabled={!name.trim() || pr <= 0} loading={save.isPending} onPress={() => save.mutate()} />}>
      <Header title={isNew ? "New service" : "Edit service"} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }} style={{ flexGrow: 0 }}>
        {photos.map((u, i) => (
          <View key={u}>
            <Photo uri={u} height={96} radius={12} style={{ width: 96 }} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove photo ${i + 1}`} onPress={() => setPhotos(photos.filter((x) => x !== u))} style={{ position: "absolute", top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}>
              <X size={14} color={colors.white} strokeWidth={2} />
            </Pressable>
          </View>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Add a photo" onPress={addPhoto} style={{ width: 96, height: 96, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: colors.line, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" }}>
          <Plus size={22} color={colors.ink2} strokeWidth={1.75} />
        </Pressable>
      </ScrollView>
      <Field testID="service-name" label="Name" value={name} onChangeText={setName} placeholder="Knotless braids, mid-back" />
      {(business?.categories?.length ?? 0) > 1 && <Chips>{business!.categories!.map((c) => <Chip key={c} label={c.replace(/_/g, " ")} on={category === c} onPress={() => setCategory(c)} />)}</Chips>}
      <Field testID="service-price" label="Price" value={price} onChangeText={(v) => setPrice(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" placeholder="95.00" />
      <Toggle label="Price varies" sub='Shows "from" before the price' value={priceFrom} onChange={setPriceFrom} />
      <View style={{ gap: 8 }}>
        <T v="small" tone="ink2">How long it takes</T>
        <Chips>{DURATIONS.map((m) => <Chip key={m} label={hrs(m)} on={mins === m} onPress={() => setMins(m)} />)}</Chips>
        <T v="small" tone="ink2">Time after, to clean up</T>
        <Chips>{BUFFERS.map((m) => <Chip key={m} label={m ? `${m} mins` : "None"} on={buffer === m} onPress={() => setBuffer(m)} />)}</Chips>
      </View>
      <View style={{ gap: 6 }}>
        <Field label="Description" value={description} onChangeText={setDescription} multiline maxLength={800} />
        <LinkText label={describe.isPending ? "Writing" : "Write it for me"} onPress={() => describe.mutate()} />
      </View>
      <List>
        <Toggle label="Take a deposit" sub="Paid when they book. Cuts no-shows." value={deposit} onChange={setDeposit} />
        {deposit && (
          <View style={{ paddingVertical: 10, gap: 10 }}>
            <Chips>
              <Chip label="Fixed amount" on={depositType === "fixed"} onPress={() => setDepositType("fixed")} />
              <Chip label="Percentage" on={depositType === "percent"} onPress={() => setDepositType("percent")} />
            </Chips>
            <Field label={depositType === "percent" ? "Percent" : "Amount"} value={depositValue} onChangeText={(v) => setDepositValue(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" hint={pr ? `${money(depositMinor, currency)} taken at booking` : undefined} />
          </View>
        )}
      </List>
      {!isNew && (addons.data?.length ?? 0) > 0 && (
        <Section title="Add-ons offered" action={<LinkText label="Manage" onPress={() => router.push("/(business)/bundles")} />}>
          <List>
            {addons.data!.map((a) => {
              const on = (a.serviceIds ?? []).includes(serviceId);
              return <Toggle key={a.id} label={a.name ?? ""} sub={`+${money(a.price, currency)}${a.durationMin ? ` · ${a.durationMin} mins` : ""}`} value={on}
                onChange={(v) => linkAddon.mutate({ addonId: a.id!, serviceIds: v ? [...(a.serviceIds ?? []), serviceId] : (a.serviceIds ?? []).filter((x) => x !== serviceId) })} />;
            })}
          </List>
        </Section>
      )}
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
      {!isNew && <Button kind="danger" title="Delete service" onPress={() => Alert.alert(`Delete ${name}?`, "Bookings already made keep their details.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => remove.mutate() }])} />}
      {!isNew && s === undefined && !services.isLoading && <Row title="This service no longer exists" />}
    </Screen>
  );
}
