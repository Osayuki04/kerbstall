import type { LucideIcon } from "lucide-react-native";
import { colors } from "@plug/ui-tokens";

export const tabIcon = (I: LucideIcon) =>
  function TabIcon({ color }: { color: unknown }) {
    return <I size={22} color={typeof color === "string" ? color : colors.ink3} strokeWidth={1.75} />;
  };

export const tabScreenOptions = {
  headerShown: false,
  tabBarActiveTintColor: colors.green,
  tabBarInactiveTintColor: colors.ink3,
  tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.line, height: 84, paddingTop: 8 },
  tabBarLabelStyle: { fontFamily: "DMSans_500Medium", fontSize: 11 },
  sceneStyle: { backgroundColor: colors.bg },
} as const;
