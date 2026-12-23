import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Switch, View } from "react-native";
import { Camera, Clock, MapPin, X } from "lucide-react-native";
import { locatePostcode } from "@plug/api-client";
import { TabTitle, errorText, showError } from "@/components/biz";
import { Async, Badge, Button, Card, Field, Header, IconButton, Note, Row, Screen, T, Toggle, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { pickAndUpload } from "@/lib/upload";

type Card_ = Schemas["BusinessDirectoryLocationCard"];
type Sharing = Schemas["BusinessDirectorySharing"];
const SHARING: { key: keyof Sharing; title: string; on: string; off: string }[] = [
  { key: "services", title: "Services & prices", on: "Same menu everywhere", off: "Each location sets its own" },
  { key: "clients", title: "Clients", on: "One client list", off: "Each location keeps its own clients" },
  { key: "stock", title: "Stock", on: "One stock count", off: "Track separately per location" },
];

/** B42 Locations: each place with its address and team, what's shared across them, and adding another. */
export default function Locations() {
  const qc = useQueryClient();
  const { id, p, business } = useBiz();
  const key = ["locations-overview", id];
  const overview = useQuery({ queryKey: key, queryFn: () => unwrap(api.GET("/v1/business/{businessId}/locations/overview", { params: p() })) });
  const [editing, setEditing] = useState<string | "new" | null>(null);

  const share = useMutation({
    mutationFn: (s: Sharing) => unwrap(api.PUT("/v1/business/{businessId}/locations/sharing", { params: p(), body: s })),
    onMutate: (s) => { const prev = qc.getQueryData<typeof overview.data>(key); if (prev) qc.setQueryData(key, { ...prev, sharing: s }); return { prev }; },
    onError: (e, _s, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); showError(e); },
    onSettled: () => { void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: ["locations", id] }); },
  });
  const add = () => overview.data?.canAddMore === false
    ? Alert.alert("More locations come with Kerbstall Pro", undefined, [{ text: "Not now", style: "cancel" }, { text: "See Kerbstall Pro", onPress: () => router.push("/(business)/plan") }])
    : setEditing("new");

  return (
    <Screen>
      <Header />
      <TabTitle title="Locations" onAdd={add} addLabel="Add a location" />
      <Async q={overview}>
        {(o) => (
          <View style={{ gap: 16 }}>
            <Card style={{ paddingVertical: 4 }}>
              {(o.locations ?? []).map((l: Card_, i) => (
                <Pressable key={l.id} accessibilityRole="button" accessibilityLabel={`${l.name}, ${l.addressLine ?? ""}`} onPress={() => setEditing(l.id!)}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                  {l.photoUrl ? <Image source={l.photoUrl} style={{ width: 56, height: 56, borderRadius: 10 }} accessibilityIgnoresInvertColors />
                    : <View style={{ width: 56, height: 56, borderRadius: 10, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}><MapPin size={20} color={colors.ink2} strokeWidth={1.75} /></View>}
                  <View style={{ flex: 1, gap: 3 }}>
                    <T v="bodyStrong">{l.name}</T>
                    <T v="caption" tone="ink2" lines={1}>{[l.addressLine, `${l.staffCount ?? 0} staff`].filter(Boolean).join(" · ")}</T>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {l.main && <Badge label="Main" />}
                      <Badge kind="neutral" label={l.statusLabel ?? (l.openNow ? "Open" : "Closed")} />
                    </View>
                  </View>
                </Pressable>
              ))}
            </Card>
            {(o.locations?.length ?? 0) > 1 ? (
              <>
                <T v="caption" tone="ink3" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>Shared across locations</T>
                <Card style={{ paddingVertical: 4 }}>
                  {SHARING.map((s, i) => {
                    const on = !!o.sharing?.[s.key];
                    return (
                      <View key={s.key} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                        <View style={{ flex: 1 }}>
                          <T v="bodyStrong">{s.title}</T>
                          <T v="caption" tone="ink2">{on ? s.on : s.off}</T>
                        </View>
                        <Switch accessibilityLabel={`Share ${s.title} across locations`} value={on} onValueChange={(v) => share.mutate({ ...o.sharing, [s.key]: v })} trackColor={{ true: colors.accent, false: colors.line }} thumbColor={colors.white} />
                      </View>
                    );
                  })}
                </Card>
              </>
            ) : (
              <Note icon={MapPin}>Open a second place? Add it here. You choose whether services, clients and stock are shared.</Note>
            )}
          </View>
        )}
      </Async>
      <LocationSheet value={editing} country={business?.country ?? "GB"} onClose={() => setEditing(null)} onSaved={() => { void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: ["locations", id] }); setEditing(null); }} />
    </Screen>
  );
}

function LocationSheet({ value, country, onClose, onSaved }: { value: string | "new" | null; country: string; onClose: () => void; onSaved: () => void }) {
  const { id, p } = useBiz();
  const uk = country === "GB";
  const locations = useQuery({ queryKey: ["locations", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/locations", { params: p() })), enabled: !!value });
  const existing = value && value !== "new" ? locations.data?.find((l) => l.id === value) : undefined;
  const [name, setName] = useState("");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [postcode, setPostcode] = useState("");
  const [mobile, setMobile] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (!value) return;
    setName(existing?.name ?? ""); setLine1(existing?.addressLine1 ?? ""); setCity(existing?.city ?? ""); setPostcode(existing?.postcode ?? "");
    setMobile(!!existing?.mobile); setPhoto(existing?.photoUrl ?? null); setCoords(existing?.lat != null && existing.lng != null ? { lat: existing.lat, lng: existing.lng } : null);
  }, [value, existing?.id]);

  const here = async () => {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") return Alert.alert("Location is off", "Allow location, or type the address.");
    const pos = await Location.getCurrentPositionAsync({});
    setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    const [a] = await Location.reverseGeocodeAsync(pos.coords).catch(() => []);
    if (a) { setLine1([a.streetNumber, a.street].filter(Boolean).join(" ")); setCity(a.city ?? a.subregion ?? ""); if (a.postalCode) setPostcode(a.postalCode); }
  };

  const save = useMutation({
    mutationFn: async () => {
      let at = coords;
      if (uk && postcode.trim() && postcode.trim() !== existing?.postcode) {
        const found = await locatePostcode(postcode);
        if (!found) throw new Error("We could not find that postcode. Check it and try again.");
        at = { lat: found.lat, lng: found.lng };
      }
      if (!at) throw new Error(uk ? "Enter the postcode." : "Tap 'Use where I am' so clients can find it.");
      const outward = postcode.trim().toUpperCase().split(/\s+/)[0];
      const body = {
        name: name.trim(), addressLine1: line1.trim(), city: city.trim(), postcode: postcode.trim() || undefined, mobile,
        areaLabel: [city.trim(), outward].filter(Boolean).join(" "), lat: at.lat, lng: at.lng, photoUrl: photo ?? undefined,
      };
      return existing ? unwrap(api.PATCH("/v1/business/{businessId}/locations/{locationId}", { params: p({ locationId: existing.id! }), body }))
        : unwrap(api.POST("/v1/business/{businessId}/locations", { params: p(), body }));
    },
    onSuccess: onSaved,
  });
  const makeMain = useMutation({ mutationFn: () => unwrap(api.PATCH("/v1/business/{businessId}/locations/{locationId}", { params: p({ locationId: existing!.id! }), body: { main: true } })), onSuccess: onSaved, onError: showError });
  const remove = useMutation({ mutationFn: () => unwrap(api.DELETE("/v1/business/{businessId}/locations/{locationId}", { params: p({ locationId: existing!.id! }) })), onSuccess: onSaved, onError: showError });

  return (
    <Modal visible={!!value} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <T v="heading">{existing ? existing.name : "New location"}</T>
          <IconButton icon={X} label="Close" onPress={onClose} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Add a photo of this place" onPress={async () => { try { const f = await pickAndUpload("business_photo"); if (f) setPhoto(f.url); } catch (e) { showError(e); } }}
          style={{ height: 120, borderRadius: 14, backgroundColor: colors.surface, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
          {photo ? <Image source={photo} style={{ position: "absolute", width: "100%", height: "100%" }} contentFit="cover" accessibilityIgnoresInvertColors /> : null}
          <View style={{ backgroundColor: colors.white, borderRadius: 16, padding: 6 }}><Camera size={18} color={colors.ink} strokeWidth={1.75} /></View>
        </Pressable>
        <Field label="Name" value={name} onChangeText={setName} placeholder="Jewellery Quarter" />
        <Field label="Address" value={line1} onChangeText={setLine1} />
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1 }}><Field label="Town or city" value={city} onChangeText={setCity} /></View>
          <View style={{ flex: 1 }}><Field label={uk ? "Postcode" : "Postal code"} value={postcode} onChangeText={setPostcode} autoCapitalize="characters" /></View>
        </View>
        {!uk && <Button kind="secondary" small icon={MapPin} title={coords ? "Location set" : "Use where I am"} onPress={() => void here()} />}
        <Toggle label="I travel to clients from here" value={mobile} onChange={setMobile} />
        {existing && <Row left={<Clock size={20} color={colors.ink} strokeWidth={1.75} />} title="Opening hours" onPress={() => { onClose(); router.push({ pathname: "/(business)/hours", params: { locationId: existing.id! } }); }} chevron />}
        {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
        <Button title={existing ? "Save" : "Add location"} disabled={!name.trim() || !city.trim()} loading={save.isPending} onPress={() => save.mutate()} />
        {existing && !existing.main && (
          <>
            <Button kind="secondary" title="Make this the main location" loading={makeMain.isPending} onPress={() => makeMain.mutate()} />
            <Button kind="danger" title="Close this location" loading={remove.isPending} onPress={() => Alert.alert(`Close ${existing.name}?`, "Clients can no longer book there. Past bookings stay in your records.", [{ text: "Cancel", style: "cancel" }, { text: "Close it", style: "destructive", onPress: () => remove.mutate() }])} />
          </>
        )}
      </ScrollView>
    </Modal>
  );
}
