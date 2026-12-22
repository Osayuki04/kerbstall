import { Redirect } from "expo-router";
import { useSession } from "@/stores/session";

/** C01: the native splash covers start-up; then send people where they belong. */
export default function Index() {
  const { me, mode, businessId } = useSession();
  if (!me) return <Redirect href="/(auth)/welcome" />;
  if (!me.name) return <Redirect href="/(auth)/profile" />;
  if (mode === "business") return <Redirect href={businessId ? "/(business)/(tabs)" : "/(business-onboarding)"} />;
  return <Redirect href="/(customer)/(tabs)" />;
}
