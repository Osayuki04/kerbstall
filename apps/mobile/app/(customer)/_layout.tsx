import { Redirect, Stack } from "expo-router";
import { colors } from "@plug/ui-tokens";
import { useSession } from "@/stores/session";

export default function CustomerLayout() {
  const me = useSession((s) => s.me);
  if (!me) return <Redirect href="/(auth)/welcome" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
