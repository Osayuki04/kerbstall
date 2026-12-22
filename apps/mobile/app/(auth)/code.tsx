import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Button, Field, Header, LinkText, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { config } from "@/lib/config";
import { sendCode, verifyCode } from "@/lib/session";
import { registerForPush } from "@/notifications";
import { useSession } from "@/stores/session";

/** C04 OTP code. On success: new people add their name (C05); everyone else goes home. */
export default function Code() {
  const { phone, next } = useLocalSearchParams<{ phone: string; next?: string }>();
  const setMe = useSession((s) => s.setMe);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(30);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function submit(value = code) {
    if (!/^\d{6}$/.test(value)) return setError("The code is 6 digits");
    setBusy(true);
    setError(null);
    try {
      await verifyCode(phone, value);
      const me = await unwrap(api.GET("/v1/me"));
      setMe(me);
      void registerForPush().catch(() => undefined);
      router.replace(me.name ? "/" : "/(auth)/profile");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen bottom={<Button testID="verify" title="Continue" onPress={() => submit()} loading={busy} disabled={code.length !== 6} />}>
      <Header />
      <T v="display">Enter the code</T>
      <T tone="ink2">We sent a 6-digit code to {phone}.</T>
      <Field
        testID="otp"
        label="Code"
        value={code}
        onChangeText={(v) => { const d = v.replace(/\D/g, "").slice(0, 6); setCode(d); if (d.length === 6) void submit(d); }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={6}
        error={error}
        style={{ fontSize: 24, letterSpacing: 10, textAlign: "center", fontFamily: "DMSans_600SemiBold" }}
        autoFocus
      />
      {config.authMode === "dev" && <T v="caption" tone="ink3">Local mode: the code is 000000.</T>}
      <View style={{ flexDirection: "row", gap: 16 }}>
        {wait > 0 ? <T v="small" tone="ink3">Send again in {wait}s</T> : <LinkText label="Send again" onPress={() => { setWait(30); void sendCode(phone); }} />}
        <LinkText label="Trouble getting it?" onPress={() => router.push({ pathname: "/(auth)/reset", params: { phone, next } })} />
      </View>
    </Screen>
  );
}
