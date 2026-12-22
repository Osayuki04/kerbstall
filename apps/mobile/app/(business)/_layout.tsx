import { Redirect, Stack } from "expo-router";
import { colors } from "@plug/ui-tokens";
import { useSession } from "@/stores/session";

/** Business mode: needs a signed-in person and a chosen business; otherwise back to set-up. */
export default function BusinessLayout() {
  const { me, businessId } = useSession();
  if (!me) return <Redirect href="/(auth)/welcome" />;
  if (!businessId) return <Redirect href="/(business-onboarding)" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
