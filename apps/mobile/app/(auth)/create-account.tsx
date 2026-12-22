import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { CalendarCheck, Store } from "lucide-react-native";
import { Button, Header, Screen, T, colors } from "@/components/ui";
import { useSession, type Mode } from "@/stores/session";

/** C02 Create account: are you here to book, or to run a business? Either way the next step is your number. */
export default function CreateAccount() {
  const setMode = useSession((s) => s.setMode);
  const [mode, set] = useState<Mode>("customer");
  const options = [
    { key: "customer" as const, icon: CalendarCheck, title: "I want to book and order", body: "Find people near you, book, pay and message them." },
    { key: "business" as const, icon: Store, title: "I run a business", body: "Take bookings and orders, deposits and reminders." },
  ];
  return (
    <Screen bottom={<Button testID="continue" title="Continue" onPress={() => { setMode(mode); router.push({ pathname: "/(auth)/phone", params: { next: "create" } }); }} />}>
      <Header />
      <T v="display">Create your account</T>
      <T tone="ink2">One account works for both. You can switch any time from Account.</T>
      <View style={{ gap: 12 }} accessibilityRole="radiogroup">
        {options.map((o) => {
          const on = mode === o.key;
          return (
            <Pressable key={o.key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => set(o.key)}
              style={{ flexDirection: "row", gap: 14, padding: 16, borderRadius: 16, backgroundColor: colors.white, borderWidth: on ? 1.5 : 1, borderColor: on ? colors.green : colors.line }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.tint, alignItems: "center", justifyContent: "center" }}><o.icon size={22} color={colors.greenDark} strokeWidth={1.75} /></View>
              <View style={{ flex: 1, gap: 2 }}><T v="bodyStrong">{o.title}</T><T v="small" tone="ink2">{o.body}</T></View>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}
