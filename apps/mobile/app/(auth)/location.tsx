import * as Location from "expo-location";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { MapPin } from "lucide-react-native";
import { Button, Header, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/stores/session";

/** C06 Location permission. Only a rough home area is stored, to sort results by distance. */
export default function LocationStep() {
  const setMe = useSession((s) => s.setMe);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);

  async function allow() {
    setBusy(true);
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status === "granted") {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const round = (n: number) => Math.round(n * 100) / 100; // about 1 km: enough for "near you"
      setMe(await unwrap(api.PATCH("/v1/me", { body: { homeLat: round(pos.coords.latitude), homeLng: round(pos.coords.longitude) } })));
      router.replace("/(auth)/interests");
    } else setDenied(true);
    setBusy(false);
  }

  return (
    <Screen bottom={<>
      <Button testID="allow-location" title="Use my location" onPress={allow} loading={busy} />
      <Button title="Not now" kind="secondary" onPress={() => router.replace("/(auth)/interests")} />
    </>}>
      <Header back={false} />
      <View style={{ alignItems: "center", paddingVertical: 24 }}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
          <MapPin size={40} color={colors.accent} strokeWidth={1.75} />
        </View>
      </View>
      <T v="display">See what is near you</T>
      <T tone="ink2">We use your location to show businesses and today&apos;s food close by. We keep only a rough area, never your exact address.</T>
      {denied && <T v="small" tone="ink2">No problem. You can search by area instead, or turn location on later in Settings.</T>}
    </Screen>
  );
}
