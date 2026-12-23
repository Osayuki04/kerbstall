import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { OAuthButtons } from "@/components/OAuthButtons";
import { Button, Field, Header, LinkText, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { auth, resetSide } from "@/lib/session";
import { registerForPush } from "@/notifications";
import { useSession } from "@/stores/session";

/** Only paths inside the app that an invite link may send people back to. */
const safeNext = (n?: string) => (n && /^\/join\/[\w-]+$/.test(n) ? n : null);
/** C04 Log in with a username (or email) and password. */
export default function LogIn() {
  const { setMe, setMode } = useSession();
  const next = safeNext(useLocalSearchParams<{ next?: string }>().next);
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!login.trim() || !password) return setError("Enter your username and password");
    setBusy(true);
    setError(null);
    try {
      await auth.signIn(login, password);
      const me = await unwrap(api.GET("/v1/me"));
      setMe(me);
      // A new account starts on its own side, never on the side or business of whoever signed in before.
      resetSide();
      if (me.defaultMode === "business") setMode("business");
      void registerForPush().catch(() => undefined);
      router.replace((next ?? "/") as "/");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen bottom={<Button testID="log-in" title="Log in" onPress={submit} loading={busy} />}>
      <Header />
      <T v="display">Welcome back</T>
      <Field testID="login" label="Username or email" value={login} onChangeText={setLogin} autoCapitalize="none" autoCorrect={false}
        autoComplete="username" textContentType="username" autoFocus />
      <Field testID="password" label="Password" value={password} onChangeText={setPassword} secureTextEntry={!show} autoCapitalize="none"
        autoComplete="password" textContentType="password" onSubmitEditing={submit} returnKeyType="go" error={error} />
      <LinkText label={show ? "Hide password" : "Show password"} onPress={() => setShow((s) => !s)} />
      <LinkText label="Forgot your password?" onPress={() => router.push("/(auth)/reset")} />
      <OAuthButtons next={next} />
    </Screen>
  );
}
