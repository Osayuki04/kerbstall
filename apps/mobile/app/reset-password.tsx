import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { passwordProblem } from "@plug/api-client";
import { Button, Field, Header, Screen, T } from "@/components/ui";
import { auth, clearSession } from "@/lib/session";
import { useSession } from "@/stores/session";

/** Opened from the reset email (https://kerbstall.com/reset-password?token=… or plug://reset-password?token=…). */
export default function ResetPassword() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const setMe = useSession((s) => s.setMe);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function save() {
    const p = passwordProblem(password);
    if (p) return setError(p);
    setBusy(true);
    setError(null);
    try {
      await auth.resetPassword(token ?? "", password);
      await clearSession();
      setMe(null);
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!token)
    return (
      <Screen bottom={<Button title="Send a new link" onPress={() => router.replace("/(auth)/reset")} />}>
        <Header title="That link is not complete" />
        <T tone="ink2">Open the link from the email again, or ask for a new one.</T>
      </Screen>
    );

  if (done)
    return (
      <Screen bottom={<Button testID="go-log-in" title="Log in" onPress={() => router.replace("/(auth)/log-in")} />}>
        <Header title="Password changed" back={false} />
        <T tone="ink2">You are signed out on every device. Log in with your new password.</T>
      </Screen>
    );

  return (
    <Screen bottom={<Button testID="save-password" title="Save new password" onPress={save} loading={busy} />}>
      <Header title="Choose a new password" />
      <Field testID="password" label="New password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
        autoComplete="password-new" textContentType="newPassword" hint="At least 8 characters" error={error} autoFocus />
    </Screen>
  );
}
