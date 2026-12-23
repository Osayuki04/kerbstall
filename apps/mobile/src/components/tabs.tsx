import type { LucideIcon } from "lucide-react-native";
import { colors, fontFamily, size } from "@plug/design";

/** Tab icons: hairline when idle, a heavier black stroke when this is the tab you are on. */
export const tabIcon = (I: LucideIcon) =>
  function TabIcon({ color, focused }: { color: unknown; focused?: boolean }) {
    return <I size={23} color={typeof color === "string" ? color : colors.ink3} strokeWidth={focused ? 2.1 : size.iconStroke} />;
  };

export const tabScreenOptions = {
  headerShown: false,
  tabBarActiveTintColor: colors.ink,
  tabBarInactiveTintColor: colors.ink3,
  tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.line, borderTopWidth: 1, height: 84, paddingTop: 8, elevation: 0 },
  tabBarLabelStyle: { fontFamily: fontFamily.medium, fontSize: 11, letterSpacing: 0.1 },
  tabBarBadgeStyle: { backgroundColor: colors.ink, color: colors.white, fontFamily: fontFamily.semibold, fontSize: 10 },
  sceneStyle: { backgroundColor: colors.bg },
} as const;
