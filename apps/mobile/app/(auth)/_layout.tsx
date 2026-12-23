import { Stack } from "expo-router";
import { colors } from "@plug/design";

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
