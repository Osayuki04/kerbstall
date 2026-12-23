import { useMutation } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { View } from "react-native";
import { IdCard, Lightbulb, ScanFace, Sun } from "lucide-react-native";
import { StepTop, errorText } from "@/components/biz";
import { Button, Chip, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { checkStatus, useBiz, useVerification } from "@/lib/biz";

const DOCS = ["Passport", "Driving licence", "National ID card"];
const TIPS = [
  { icon: Sun, text: "Good light, no glare on the photo page." },
  { icon: IdCard, text: "All four corners in the frame." },
  { icon: ScanFace, text: "Then a quick selfie so we know it is you." },
];

/**
 * B05 Check your ID. The document photo and the selfie (B06) are taken inside the identity provider's own
 * hosted check (Stripe Identity in the UK, Smile ID in Nigeria and Ghana), so the images never pass through Kerbstall.
 */
export default function IdCheck() {
  const { p, business } = useBiz();
  const verification = useVerification();
  const [doc, setDoc] = useState(DOCS[0]!);
  const status = checkStatus(verification.data, "id_document");
  const done = status === "approved" || status === "pending";

  const start = useMutation({
    mutationFn: async () => {
      const back = Linking.createURL("id-check/return");
      const s = await unwrap(api.POST("/v1/business/{businessId}/verification/id-check", { params: p(), body: { returnUrl: back } }));
      if (!s.url) throw new Error("The ID check could not start. Try again.");
      await WebBrowser.openAuthSessionAsync(s.url, back);
    },
    onSuccess: () => router.push("/(business-onboarding)/selfie"),
  });

  return (
    <Screen bottom={done
      ? <Button testID="id-continue" title="Continue" onPress={() => router.push("/(business-onboarding)/licences")} />
      : <Button testID="id-start" title="Start the check" loading={start.isPending} onPress={() => start.mutate()} />}>
      <StepTop step={4} title="Check your ID" body={`We check every ${business?.type === "food" ? "seller" : "business"} on Kerbstall. It takes about two minutes.`} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {DOCS.map((d) => <Chip key={d} label={d} on={doc === d} onPress={() => setDoc(d)} />)}
      </View>
      <View style={{ height: 190, borderRadius: 16, backgroundColor: colors.inverse, alignItems: "center", justifyContent: "center" }} accessible accessibilityLabel={`${doc} frame`}>
        <View style={{ width: "78%", height: 124, borderRadius: 12, borderWidth: 2, borderColor: "rgba(255,255,255,0.7)", borderStyle: "dashed", alignItems: "center", justifyContent: "center" }}>
          <IdCard size={32} color={colors.surface} strokeWidth={1.5} />
          <T v="small" tone="white" style={{ marginTop: 6 }}>{doc} photo page</T>
        </View>
      </View>
      <View style={{ gap: 12 }}>
        {TIPS.map((t) => (
          <View key={t.text} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <t.icon size={18} color={colors.accent} strokeWidth={1.75} />
            <T v="small" tone="ink2" style={{ flex: 1 }}>{t.text}</T>
          </View>
        ))}
      </View>
      {done && (
        <View style={{ flexDirection: "row", gap: 10, backgroundColor: colors.surface, borderRadius: 12, padding: 12 }}>
          <Lightbulb size={18} color={colors.accent} strokeWidth={1.75} />
          <T v="small" style={{ flex: 1, color: colors.ink }}>{status === "approved" ? "Your ID is checked." : "Your ID is with us. We will let you know when it is checked."}</T>
        </View>
      )}
      {start.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(start.error)}</T>}
    </Screen>
  );
}
