import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Async, Button, Chip, Header, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/stores/session";

/** C07 Interests: what do you book? Shapes the home feed. Skippable. */
export default function Interests() {
  const setMe = useSession((s) => s.setMe);
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => unwrap(api.GET("/v1/public/categories")) });
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function done() {
    setBusy(true);
    if (picked.length) setMe(await unwrap(api.PATCH("/v1/me", { body: { interests: picked } })));
    router.replace("/(customer)/(tabs)");
  }

  return (
    <Screen bottom={<Button testID="finish-interests" title={picked.length ? "Done" : "Skip for now"} onPress={done} loading={busy} kind={picked.length ? "primary" : "secondary"} />}>
      <Header back={false} />
      <T v="display">What do you book?</T>
      <T tone="ink2">Pick a few and we will put them first.</T>
      <Async q={cats}>
        {(list) => (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {list.map((c) => (
              <Chip key={c.key} label={c.label ?? c.key ?? ""} on={picked.includes(c.key!)} onPress={() => setPicked((p) => (p.includes(c.key!) ? p.filter((x) => x !== c.key) : [...p, c.key!]))} />
            ))}
          </View>
        )}
      </Async>
    </Screen>
  );
}
