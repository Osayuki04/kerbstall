import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import * as Linking from "expo-linking";
import { MessageCircle, Phone, Smartphone } from "lucide-react-native";
import { Header, List, Row, Screen, T, colors, Note } from "@/components/ui";
import { sendCode } from "@/lib/session";

/**
 * C05 "Reset password". Plug has no passwords: you sign in with a code to your phone.
 * This screen helps when the code does not arrive: resend by text or WhatsApp, or get help if the number changed.
 */
export default function Reset() {
  const { phone, next } = useLocalSearchParams<{ phone?: string; next?: string }>();
  const [sent, setSent] = useState<string | null>(null);

  async function resend(channel: "sms" | "whatsapp") {
    if (!phone) return router.replace("/(auth)/phone");
    await sendCode(phone, channel);
    setSent(channel === "sms" ? "We sent a new code by text." : "We sent a code on WhatsApp.");
    setTimeout(() => router.replace({ pathname: "/(auth)/code", params: { phone, next } }), 900);
  }

  return (
    <Screen>
      <Header title="Trouble signing in" />
      <T tone="ink2">Plug does not use passwords. We text a code to your phone each time you sign in.</T>
      <List>
        <Row left={<Smartphone size={20} color={colors.ink} strokeWidth={1.75} />} title="Send a new code by text" sub={phone} onPress={() => resend("sms")} chevron />
        <Row left={<MessageCircle size={20} color={colors.ink} strokeWidth={1.75} />} title="Send it on WhatsApp" sub="Useful when texts are slow" onPress={() => resend("whatsapp")} chevron />
        <Row left={<Phone size={20} color={colors.ink} strokeWidth={1.75} />} title="I changed my number" sub="We will check it is you and move your account" onPress={() => Linking.openURL("mailto:help@plug.to?subject=Changed%20number")} chevron />
      </List>
      {sent && <Note>{sent}</Note>}
    </Screen>
  );
}
