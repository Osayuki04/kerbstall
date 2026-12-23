import { router } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { passwordProblem } from "@plug/api-client";
import { Button, Field, Header, Screen, T } from "@/components/ui";
import { auth } from "@/lib/session";
import { useSession } from "@/stores/session";

/** Change password. Other devices are signed out; this one stays signed in. */
export default function ChangePassword() {
  const me = useSession((s) => s.me);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const p = passwordProblem(next, me?.username ?? "", me?.email ?? "");
    if (!current) return setError("Enter your current password");
    if (p) return setError(p);
    setBusy(true);
    setError(null);
    try {
      await auth.changePassword(current, next);
      Alert.alert("Password changed", "Other devices have been signed out.");
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen bottom={<Button testID="save-password" title="Save" onPress={save} loading={busy} />}>
      <Header title="Change password" />
      {me?.username && <T tone="ink2">Signed in as @{me.username}</T>}
      <Field label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoComplete="password" textContentType="password" autoFocus />
      <Field label="New password" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" autoComplete="password-new" textContentType="newPassword" hint="At least 8 characters" error={error} />
    </Screen>
  );
}
