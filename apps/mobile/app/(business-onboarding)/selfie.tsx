import { router } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { CheckCircle2, XCircle } from "lucide-react-native";
import { StepTop } from "@/components/biz";
import { Button, Screen, T, colors } from "@/components/ui";
import { checkStatus, useVerification } from "@/lib/biz";

/**
 * B06 Selfie. The selfie itself is taken in the provider's hosted check; this screen waits for its answer.
 * Results arrive by webhook, so we poll the verification summary.
 */
export default function Selfie() {
  const v = useVerification({ poll: true });
  const id = checkStatus(v.data, "id_document");
  const selfie = checkStatus(v.data, "selfie");
  const failed = id === "rejected" || selfie === "rejected" || id === "needs_info" || selfie === "needs_info";
  const done = !failed && [id, selfie].every((s) => s === "approved" || s === "pending");
  const notStarted = !v.isLoading && id === "missing" && selfie === "missing";

  useEffect(() => {
    if (done && id === "approved" && selfie === "approved") {
      const t = setTimeout(() => router.replace("/(business-onboarding)/licences"), 900);
      return () => clearTimeout(t);
    }
  }, [done, id, selfie]);

  return (
    <Screen bottom={failed || notStarted
      ? <Button title="Try again" onPress={() => router.replace("/(business-onboarding)/id-check")} />
      : <Button testID="selfie-continue" title="Continue" disabled={!done} onPress={() => router.replace("/(business-onboarding)/licences")} />}>
      <StepTop step={4} title="Now a quick selfie" body="We match your face to your ID. The photo is only used for this check." />
      <View style={{ height: 320, borderRadius: 16, backgroundColor: colors.inverse, alignItems: "center", justifyContent: "center", gap: 18 }}>
        <View style={{ width: 170, height: 220, borderRadius: 110, borderWidth: 3, borderColor: done ? colors.surface : "rgba(255,255,255,0.6)", alignItems: "center", justifyContent: "center" }}>
          {failed ? <XCircle size={40} color={colors.white} strokeWidth={1.5} />
            : done ? <CheckCircle2 size={40} color={colors.surface} strokeWidth={1.5} />
            : <ActivityIndicator color={colors.white} />}
        </View>
        <T tone="white" accessibilityRole="alert">
          {failed ? "We could not match your selfie" : notStarted ? "The check was not finished" : done ? (selfie === "approved" ? "Matched" : "Got it. We are checking it now.") : "Hold still"}
        </T>
      </View>
      {failed && <T v="small" tone="ink2">Use good light, take off glasses and a hat, and keep your whole face in the oval.</T>}
    </Screen>
  );
}
