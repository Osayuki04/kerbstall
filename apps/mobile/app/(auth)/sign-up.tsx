import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ApiError, passwordProblem, usernameProblem } from "@plug/api-client";
import { OAuthButtons } from "@/components/OAuthButtons";
import { Button, Field, Header, LinkText, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { auth } from "@/lib/session";
import { registerForPush } from "@/notifications";
import { useSession } from "@/stores/session";

/** Only paths inside the app that an invite link may send people back to. */
const safeNext = (n?: string) => (n && /^\/join\/[\w-]+$/.test(n) ? n : null);
/** C03 Your details: name, username, email and password. Business owners go on to set up their business. */
export default function SignUp() {
  const { mode, setMe } = useSession();
  const next = safeNext(useLocalSearchParams<{ next?: string }>().next);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const found: Record<string, string> = {};
    if (name.trim().length < 2) found.name = "Add your name";
    const u = usernameProblem(username);
    if (u) found.username = u;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) found.email = "That email does not look right";
    const p = passwordProblem(password, username, email);
    if (p) found.password = p;
    setErrors(found);
    setError(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await auth.signUp({ username, email, password, name: name.trim(), defaultMode: mode });
      setMe(await unwrap(api.GET("/v1/me")));
      void registerForPush().catch(() => undefined);
      if (next) router.replace(next as "/");
      else router.replace(mode === "business" ? "/(business-onboarding)" : "/(auth)/location");
    } catch (e) {
      if (e instanceof ApiError && e.code === "username-taken") setErrors({ username: e.message });
      else if (e instanceof ApiError && e.code === "email-taken") setErrors({ email: e.message });
      else if (e instanceof ApiError && e.code === "weak-password") setErrors({ password: e.message });
      else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen bottom={<Button testID="create" title="Create account" onPress={submit} loading={busy} />}>
      <Header />
      <T v="display">Your details</T>
      <T tone="ink2">Businesses see your name on bookings and orders.</T>
      <Field testID="name" label="Full name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" error={errors.name} autoFocus />
      <Field testID="username" label="Username" value={username} onChangeText={(v) => setUsername(v.replace(/\s/g, "").toLowerCase())}
        autoCapitalize="none" autoCorrect={false} autoComplete="username-new" textContentType="username" hint="Letters, numbers, dots and underscores" error={errors.username} />
      <Field testID="email" label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email"
        textContentType="emailAddress" hint="For receipts and password resets" error={errors.email} />
      <Field testID="password" label="Password" value={password} onChangeText={setPassword} secureTextEntry={!show} autoCapitalize="none"
        autoComplete="password-new" textContentType="newPassword" hint="At least 8 characters" error={errors.password} />
      <LinkText label={show ? "Hide password" : "Show password"} onPress={() => setShow((s) => !s)} />
      {error && <T tone="danger" accessibilityRole="alert">{error}</T>}
      <OAuthButtons next={next} />
    </Screen>
  );
}
