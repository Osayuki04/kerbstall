import * as Linking from "expo-linking";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { View } from "react-native";
import { ApiError, oauthUrl, tokenFromRedirect, type OAuthProvider } from "@plug/api-client";
import { Button, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { config } from "@/lib/config";
import { auth, resetSide } from "@/lib/session";
import { registerForPush } from "@/notifications";
import { useSession } from "@/stores/session";

/** Continue with Google or Microsoft: Supabase Auth signs the person in, then the API swaps that for a Kerbstall session. */
export function OAuthButtons({ next }: { next?: string | null }) {
  const { setMe, setMode } = useSession();
  const [busy, setBusy] = useState<OAuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!config.supabaseUrl || config.oauthProviders.length === 0) return null;

  async function go(provider: OAuthProvider) {
    setBusy(provider);
    setError(null);
    try {
      // plug://auth-callback in a build, exp://…/--/auth-callback in Expo Go. Both need to be on Supabase's redirect list.
      const redirect = Linking.createURL("auth-callback");
      const result = await WebBrowser.openAuthSessionAsync(oauthUrl(config.supabaseUrl, provider, redirect), redirect);
      if (result.type !== "success") return;
      const read = tokenFromRedirect(result.url);
      if ("error" in read) return setError(read.error);
      await auth.signInWithSupabase(read.token);
      const me = await unwrap(api.GET("/v1/me"));
      setMe(me);
      resetSide();
      if (me.defaultMode === "business") setMode("business");
      void registerForPush().catch(() => undefined);
      router.replace((next ?? "/") as "/");
    } catch (e) {
      setError(
        e instanceof ApiError && e.code === "email-taken"
          ? "An account already uses this email. Log in with your password instead."
          : (e as Error).message,
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <T tone="ink2" v="caption" style={{ textAlign: "center" }}>
        or
      </T>
      {config.oauthProviders.includes("google") && (
        <Button testID="oauth-google" kind="secondary" title="Continue with Google" onPress={() => go("google")} loading={busy === "google"} disabled={!!busy} />
      )}
      {config.oauthProviders.includes("azure") && (
        <Button testID="oauth-microsoft" kind="secondary" title="Continue with Microsoft" onPress={() => go("azure")} loading={busy === "azure"} disabled={!!busy} />
      )}
      {error && (
        <T tone="danger" accessibilityRole="alert">
          {error}
        </T>
      )}
    </View>
  );
}
