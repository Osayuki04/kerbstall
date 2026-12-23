import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { CheckCircle2, Circle, Clock, XCircle } from "lucide-react-native";
import { errorText } from "@/components/biz";
import { Button, Header, List, Row, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz, useVerification } from "@/lib/biz";

const LABEL: Record<string, string> = {
  phone: "Phone number", email: "Email", id_document: "ID document", selfie: "Selfie", address: "Proof of address",
  bank: "Payout account", licence: "Licence", food_registration: "Food hygiene certificate", location: "Where you work", food_safety: "Food safety details",
};

/** Where each missing item is fixed. */
function fix(type: string) {
  switch (type) {
    case "phone": return router.push("/(business-onboarding)/phone");
    case "email": return router.push("/(business-onboarding)/email");
    case "id_document": case "selfie": return router.push("/(business-onboarding)/id-check");
    case "address": case "licence": return router.push("/(business-onboarding)/licences");
    case "bank": return router.push("/(business-onboarding)/payouts");
    case "location": return router.push("/(business-onboarding)/location");
    case "food_registration": case "food_safety": return router.push({ pathname: "/(business)/food-safety", params: { onboarding: "1" } });
  }
}

/** B09 We're checking your details: every required check with its status, submit, then add services while we look. */
export default function Review() {
  const qc = useQueryClient();
  const { business, p, refetch } = useBiz();
  const v = useVerification({ poll: true });
  const s = v.data?.summary;
  const status = s?.businessStatus ?? business?.status;

  useEffect(() => {
    if (status === "live") { void refetch(); router.replace("/(business-onboarding)/live"); }
  }, [status, refetch]);

  const submit = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/submit", { params: p() })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["verification"] }),
  });

  const rows = [
    ...(s?.checks ?? []).map((c) => ({ type: c.type!, status: c.status! })),
    ...(s?.missing ?? []).filter((m) => m === "location" || m === "food_safety").map((m) => ({ type: m, status: "missing" })),
  ];
  const submitted = status === "in_review";
  const foodSeller = business?.type === "food";

  return (
    <Screen refreshing={v.isRefetching} onRefresh={() => void v.refetch()}
      bottom={submitted
        ? <Button testID="add-services" title={foodSeller ? "Add your menu" : "Add services"} onPress={() => router.replace(foodSeller ? "/(business)/(tabs)/stock" : "/(business)/services")} />
        : <Button testID="submit-review" title="Submit for review" disabled={!s?.canSubmit} loading={submit.isPending} onPress={() => submit.mutate()} />}>
      <Header />
      <View style={{ gap: 6 }}>
        <T v="title" style={{ fontSize: 26, lineHeight: 32 }}>{submitted ? "We're checking your details" : "Nearly there"}</T>
        <T tone="ink2">{submitted ? "Most businesses are checked within a day. Set up your services while you wait; nothing goes public until you are live." : "Finish the items below, then send them to us to check."}</T>
      </View>
      <List>
        {rows.map((r) => {
          const ok = r.status === "approved";
          const waiting = r.status === "pending";
          const bad = r.status === "rejected" || r.status === "needs_info";
          const Icon = ok ? CheckCircle2 : waiting ? Clock : bad ? XCircle : Circle;
          return (
            <Row key={r.type} testID={`check-${r.type}`}
              left={<Icon size={20} color={ok ? colors.accent : bad ? colors.danger : colors.ink3} strokeWidth={1.75} />}
              title={LABEL[r.type] ?? r.type}
              right={<T v="small" tone={ok ? "accent" : bad ? "danger" : "ink2"}>{ok ? "Done" : waiting ? "Checking" : bad ? "Fix" : "Add"}</T>}
              onPress={ok || waiting ? undefined : () => fix(r.type)}
              chevron={!ok && !waiting}
            />
          );
        })}
      </List>
      {submit.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(submit.error)}</T>}
    </Screen>
  );
}
