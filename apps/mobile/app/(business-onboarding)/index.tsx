import { router } from "expo-router";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BadgePercent, CalendarCheck, MessageSquareText, Store, X } from "lucide-react-native";
import { Button, IconButton, T, colors } from "@/components/ui";
import { useSession } from "@/stores/session";

const BENEFITS = [
  { icon: CalendarCheck, title: "Bookings and orders", body: "A booking page or menu that takes deposits and fills your diary." },
  { icon: MessageSquareText, title: "Reminders that cut no-shows", body: "Texts go out for you, with confirm and cancel built in." },
  { icon: BadgePercent, title: "Free to start", body: "No monthly fee. A small booking fee is added for your clients." },
];

/** B01 Start selling: what Plug does for a business, then into set-up. */
export default function StartSelling() {
  const setMode = useSession((s) => s.setMode);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ height: 300, backgroundColor: colors.inverse }}>
        <SafeAreaView edges={["top"]} style={{ paddingHorizontal: 20, paddingTop: 8, flexDirection: "row", justifyContent: "flex-end" }}>
          <IconButton icon={X} label="Close" onPress={() => { setMode("customer"); router.replace("/(customer)/(tabs)"); }} />
        </SafeAreaView>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 112, height: 112, borderRadius: 56, backgroundColor: "rgba(255,255,255,0.08)", alignItems: "center", justifyContent: "center" }}>
            <Store size={48} color={colors.surface} strokeWidth={1.5} />
          </View>
        </View>
      </View>
      <SafeAreaView edges={["bottom"]} style={{ flex: 1, paddingHorizontal: 20, paddingTop: 24, gap: 20 }}>
        <T v="display">Run your bookings in one place</T>
        <View style={{ gap: 16, flex: 1 }}>
          {BENEFITS.map((b) => (
            <View key={b.title} style={{ flexDirection: "row", gap: 14 }}>
              <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
                <b.icon size={20} color={colors.accent} strokeWidth={1.75} />
              </View>
              <View style={{ flex: 1 }}>
                <T v="bodyStrong">{b.title}</T>
                <T v="small" tone="ink2">{b.body}</T>
              </View>
            </View>
          ))}
        </View>
        <Button testID="get-started" title="Get started" onPress={() => router.push("/(business-onboarding)/sell")} style={{ marginBottom: 12 }} />
      </SafeAreaView>
    </View>
  );
}
