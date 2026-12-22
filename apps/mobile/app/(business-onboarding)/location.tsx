import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Camera, LocateFixed } from "lucide-react-native";
import { locatePostcode } from "@plug/api-client";
import { StepTop, errorText, showError } from "@/components/biz";
import { Button, Field, Photo, Screen, Segmented, T, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { pickAndUpload } from "@/lib/upload";

type Where = "premises" | "travel" | "both";

/** B04 Where do you work? Premises, travel to clients, or both, with an address and a photo. */
export default function WhereYouWork() {
  const qc = useQueryClient();
  const { id, business, p } = useBiz();
  const locations = useQuery({ queryKey: ["locations", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/locations", { params: p() })), enabled: !!id });
  const main = locations.data?.find((l) => l.main) ?? locations.data?.[0];

  const [where, setWhere] = useState<Where>("premises");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [postcode, setPostcode] = useState("");
  const [radius, setRadius] = useState("8");
  const [photo, setPhoto] = useState<string | null>(null);
  const [showFull, setShowFull] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const uk = (business?.country ?? "GB") === "GB";

  useEffect(() => {
    if (!main) return;
    setWhere(main.mobile ? (main.addressLine1 ? "both" : "travel") : "premises");
    setLine1(main.addressLine1 ?? "");
    setCity(main.city ?? "");
    setPostcode(main.postcode ?? "");
    setPhoto(main.photoUrl ?? null);
    if (main.travelRadiusKm) setRadius(String(Math.round(main.travelRadiusKm)));
    if (main.lat && main.lng) setCoords({ lat: main.lat, lng: main.lng });
    setShowFull(!!main.areaLabel && !!main.addressLine1 && main.areaLabel.startsWith(main.addressLine1));
  }, [main]);

  async function useHere() {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return showError(new Error("Allow location access in Settings, or type your address."));
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    const [a] = await Location.reverseGeocodeAsync(pos.coords).catch(() => []);
    if (a) {
      if (!line1) setLine1([a.streetNumber, a.street].filter(Boolean).join(" "));
      if (!city) setCity(a.city ?? a.subregion ?? "");
      if (!postcode && a.postalCode) setPostcode(a.postalCode);
    }
  }

  const save = useMutation({
    mutationFn: async () => {
      let at = coords;
      if (uk && postcode.trim()) {
        const found = await locatePostcode(postcode);
        if (!found) throw new Error("We could not find that postcode. Check it and try again.");
        at = { lat: found.lat, lng: found.lng };
      }
      if (!at) throw new Error(uk ? "Enter your postcode." : "Tap 'Use my location' so clients can find you.");
      const outward = postcode.trim().toUpperCase().split(/\s+/)[0];
      const area = [city.trim(), outward].filter(Boolean).join(" ");
      const travel = where !== "premises";
      const body = {
        name: main?.name ?? "Main",
        main: true,
        mobile: travel,
        travelRadiusKm: travel ? Number(radius) || 8 : undefined,
        addressLine1: where === "travel" ? undefined : line1.trim(),
        city: city.trim(),
        postcode: postcode.trim() || undefined,
        areaLabel: showFull && where !== "travel" ? `${line1.trim()}, ${area}` : area,
        lat: at.lat,
        lng: at.lng,
        photoUrl: photo ?? undefined,
      };
      if (main?.id) await unwrap(api.PATCH("/v1/business/{businessId}/locations/{locationId}", { params: p({ locationId: main.id }), body }));
      else await unwrap(api.POST("/v1/business/{businessId}/locations", { params: p(), body }));
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["locations", id] }); router.push("/(business-onboarding)/id-check"); },
  });

  const needsAddress = where !== "travel";
  const ready = !!city.trim() && (uk ? !!postcode.trim() : true) && (!needsAddress || !!line1.trim());

  return (
    <Screen bottom={<Button testID="location-continue" title="Continue" loading={save.isPending} disabled={!ready} onPress={() => save.mutate()} />}>
      <StepTop step={3} title="Where do you work?" body="Clients see your area. Your full address is only shared once they book, unless you choose to show it." />
      <Segmented<Where> options={[{ key: "premises", label: "At my premises" }, { key: "travel", label: "I travel" }, { key: "both", label: "Both" }]} value={where} onChange={setWhere} />
      {needsAddress && <Field testID="address-line1" label="Address" value={line1} onChangeText={setLine1} placeholder="14 Hall Street" autoComplete="street-address" />}
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}><Field label="Town or city" value={city} onChangeText={setCity} placeholder="Birmingham" /></View>
        <View style={{ flex: 1 }}><Field testID="postcode" label={uk ? "Postcode" : "Postcode (optional)"} value={postcode} onChangeText={setPostcode} autoCapitalize="characters" placeholder="B18 6BS" autoComplete="postal-code" /></View>
      </View>
      {!uk && <Button title={coords ? "Location saved" : "Use my location"} kind="secondary" icon={LocateFixed} onPress={() => void useHere().catch(showError)} />}
      {where !== "premises" && <Field label="How far will you travel? (km)" value={radius} onChangeText={setRadius} keyboardType="number-pad" maxLength={3} />}
      <View style={{ gap: 8 }}>
        <T v="small" tone="ink2">Photo of your space or your work</T>
        <Pressable accessibilityRole="button" accessibilityLabel={photo ? "Change photo" : "Add a photo"} onPress={async () => {
          try { const up = await pickAndUpload("business_photo"); if (up) setPhoto(up.url); } catch (e) { showError(e); }
        }}>
          {photo ? <Photo uri={photo} height={160} radius={14} /> : (
            <View style={{ height: 120, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: colors.line, backgroundColor: colors.white, alignItems: "center", justifyContent: "center", gap: 6 }}>
              <Camera size={22} color={colors.ink2} strokeWidth={1.75} />
              <T v="small" tone="ink2">Add a photo</T>
            </View>
          )}
        </Pressable>
      </View>
      {needsAddress && <Toggle label="Show full address publicly" sub="Off: clients see your area until they book." value={showFull} onChange={setShowFull} />}
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
    </Screen>
  );
}
