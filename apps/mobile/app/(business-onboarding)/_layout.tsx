import { Redirect, Stack } from "expo-router";
import { colors } from "@plug/ui-tokens";
import { useSession } from "@/stores/session";

/** B01–B10: set up a business, check identity and payouts, then go live. */
export default function OnboardingLayout() {
  const me = useSession((s) => s.me);
  if (!me) return <Redirect href="/(auth)/welcome" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
