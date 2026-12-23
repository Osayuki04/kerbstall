import { router } from "expo-router";
import { useState } from "react";
import { Button, Field, Header, Note, Screen, T } from "@/components/ui";
import { auth } from "@/lib/session";

/** C05 Forgot password: we email a reset link. The answer is the same whether or not the email has an account. */
export default function Reset() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Enter the email on your account");
    setBusy(true);
    setError(null);
    try {
      await auth.forgotPassword(email);
      setSent(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <Screen bottom={<Button title="Back to log in" kind="secondary" onPress={() => router.replace("/(auth)/log-in")} />}>
        <Header title="Check your email" />
        <T tone="ink2" testID="reset-sent">If {email.trim()} has a Kerbstall account, we have sent it a link to set a new password.</T>
        <Note>The link works once, for 30 minutes. Open it on this phone to set the password in the app.</Note>
      </Screen>
    );

  return (
    <Screen bottom={<Button testID="send-reset" title="Send reset link" onPress={send} loading={busy} />}>
      <Header title="Reset your password" />
      <T tone="ink2">Enter the email on your account and we will send you a link.</T>
      <Field testID="email" label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
        autoComplete="email" textContentType="emailAddress" error={error} autoFocus />
    </Screen>
  );
}
