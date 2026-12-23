import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { FileText, Info } from "lucide-react-native";
import { Steps, errorText, showError } from "@/components/biz";
import { Badge, Button, Field, Header, List, Note, Row, Screen, T, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { checkStatus, useBiz, useVerification } from "@/lib/biz";
import { pickAndUpload } from "@/lib/upload";

/** B30 Food safety: council registration, hygiene rating, certificate and allergen information. */
export default function FoodSafety() {
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const qc = useQueryClient();
  const { business, p, refetch } = useBiz();
  const v = useVerification();
  const [council, setCouncil] = useState("");
  const [ref, setRef] = useState(business?.foodRegNumber ?? "");
  const [rating, setRating] = useState<number | null>(business?.hygieneRating ?? null);
  const [allergens, setAllergens] = useState(!!business?.allergenInfoConfirmed);
  const cert = checkStatus(v.data, "food_registration");
  const certDetails = v.data?.checks?.find((c) => c.type === "food_registration")?.details as Record<string, string> | undefined;

  useEffect(() => { if (certDetails?.council && !council) setCouncil(certDetails.council); }, [certDetails, council]);
  useEffect(() => {
    if (!business) return;
    setRef((r) => r || business.foodRegNumber || "");
    setRating((r) => r ?? business.hygieneRating ?? null);
    setAllergens((a) => a || !!business.allergenInfoConfirmed);
  }, [business]);

  const upload = useMutation({
    mutationFn: async () => {
      const up = await pickAndUpload("food_registration");
      if (!up) return null;
      return unwrap(api.POST("/v1/business/{businessId}/verification/documents", { params: p(), body: { type: "food_registration", documents: [up.path], details: { council, reference: ref } as never } }));
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["verification"] }),
    onError: showError,
  });

  const save = useMutation({
    mutationFn: () => unwrap(api.PUT("/v1/business/{businessId}/food-safety", { params: p(), body: { foodRegCouncil: council.trim(), foodRegNumber: ref.trim(), hygieneRating: rating ?? undefined, allergenInfoConfirmed: allergens } })),
    onSuccess: async () => {
      await refetch();
      void qc.invalidateQueries({ queryKey: ["verification"] });
      if (onboarding) router.push("/(business-onboarding)/payouts");
      else router.back();
    },
  });

  const ready = !!council.trim() && !!ref.trim() && rating !== null && allergens && cert !== "missing";

  return (
    <Screen bottom={<Button testID="food-safety-save" title={onboarding ? "Continue" : "Save"} disabled={!ready} loading={save.isPending} onPress={() => save.mutate()} />}>
      <Header />
      {onboarding && <Steps step={6} />}
      <View style={{ gap: 6 }}>
        <T v="title" style={{ fontSize: 26, lineHeight: 32 }}>Food safety</T>
        <T tone="ink2">Food sellers need to be registered with their local council.</T>
      </View>
      <Field testID="council" label="Local council" value={council} onChangeText={setCouncil} placeholder="Birmingham City Council" />
      <Field testID="food-ref" label="Registration reference" value={ref} onChangeText={setRef} autoCapitalize="characters" placeholder="FBR-2026-04417" />
      <View style={{ gap: 8 }}>
        <T v="small" tone="ink2">Food hygiene rating</T>
        <View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="radiogroup">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`Rating ${n}`} accessibilityState={{ checked: rating === n }} onPress={() => setRating(n)}
              style={{ flex: 1, height: 48, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: rating === n ? colors.accent : colors.white, borderWidth: 1, borderColor: rating === n ? colors.accent : colors.line }}>
              <T v="heading" tone={rating === n ? "white" : "ink"}>{n}</T>
            </Pressable>
          ))}
        </View>
        <T v="caption" tone="ink3">New and not yet inspected? Pick the rating you are aiming for and update it after your visit.</T>
      </View>
      <List>
        <Row left={<FileText size={20} color={colors.ink} strokeWidth={1.75} />} title="Food hygiene certificate" sub="Level 2 or above"
          right={cert === "missing" || cert === "rejected" ? <Button small kind="quiet" title={cert === "missing" ? "Add" : "Replace"} loading={upload.isPending} onPress={() => upload.mutate()} /> : <Badge label={cert === "approved" ? "Checked" : "Uploaded"} />} />
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Info size={20} color={colors.ink} strokeWidth={1.75} />
          <View style={{ flex: 1 }}><Toggle label="Allergen information" sub="Listed on every menu item" value={allergens} onChange={setAllergens} /></View>
        </View>
      </List>
      <Note icon={Info}>Register with your council at least 28 days before you start selling. Your rating shows on your shop.</Note>
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
    </Screen>
  );
}
