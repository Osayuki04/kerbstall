import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useState } from "react";
import { Share, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { Check, Copy, PartyPopper } from "lucide-react-native";
import { Button, Card, IconButton, T, colors } from "@/components/ui";
import { useBiz } from "@/lib/biz";
import { config, webHost } from "@/lib/config";

/** B10 You're live: the booking link, copy and share, a QR code, then the dashboard. */
export default function Live() {
  const { business } = useBiz();
  const [copied, setCopied] = useState(false);
  const url = `${config.webUrl}/${business?.slug ?? ""}`;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20, gap: 20 }}>
      <View style={{ alignItems: "center", gap: 10, paddingTop: 32 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
          <PartyPopper size={32} color={colors.accent} strokeWidth={1.75} />
        </View>
        <T v="display" center>You're live</T>
        <T tone="ink2" center>{business?.name} can now take {business?.type === "food" ? "orders" : "bookings"}. Share your link to get your first one.</T>
      </View>
      <Card>
        <T v="caption" tone="ink2">Your booking link</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <T v="heading" style={{ flex: 1 }} lines={1}>{webHost()}/{business?.slug}</T>
          <IconButton icon={copied ? Check : Copy} label={copied ? "Copied" : "Copy link"} onPress={async () => { await Clipboard.setStringAsync(url); setCopied(true); }} />
        </View>
      </Card>
      <View style={{ alignItems: "center", backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 20 }} accessible accessibilityLabel="QR code for your booking link">
        <QRCode value={url} size={150} color={colors.ink} backgroundColor={colors.white} />
      </View>
      <View style={{ flex: 1 }} />
      <View style={{ gap: 10, paddingBottom: 12 }}>
        <Button title="Share link" kind="secondary" onPress={() => void Share.share({ message: `Book with ${business?.name}: ${url}`, url })} />
        <Button testID="go-dashboard" title="Go to dashboard" onPress={() => router.replace("/(business)/(tabs)")} />
      </View>
    </SafeAreaView>
  );
}
