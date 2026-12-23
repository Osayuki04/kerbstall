import { useMutation, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Check, Crown, Minus, X } from "lucide-react-native";
import { money } from "@plug/api-client";
import { errorText } from "@/components/biz";
import { Badge, Button, IconButton, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { pay, returnUrl } from "@/lib/pay";
import { useStripeSafe } from "@/lib/useStripeSafe";

type Plans = { pro: Record<string, number>; feeBps?: { free: number; pro: number }; features: string[] };
const pct = (bps?: number) => (bps === undefined ? "" : bps === 0 ? "None" : `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`);

/** B23 Kerbstall Pro: price, what you get against the free plan, and a 14-day trial. */
export default function Plan() {
  const { p, business, currency, refetch, role } = useBiz();
  const stripe = useStripeSafe();
  const plans = useQuery({ queryKey: ["plans"], queryFn: () => unwrap(api.GET("/v1/plans")) as unknown as Promise<Plans>, staleTime: 3_600_000 });
  const start = useMutation({
    mutationFn: async () => {
      const payment = await unwrap(api.POST("/v1/business/{businessId}/plan/checkout", { params: p(), body: { returnUrl: returnUrl() } }));
      return pay(payment, stripe);
    },
    onSuccess: async (r) => { if (r === "paid") { for (let i = 0; i < 5; i++) { const b = await refetch(); if (b.data?.pro) break; await new Promise((ok) => setTimeout(ok, 1500)); } } },
  });
  const price = plans.data?.pro?.[currency];
  const isPro = !!business?.pro;
  const rows: [string, boolean | string, boolean | string][] = [
    ["Booking page and deposits", true, true],
    ...(plans.data?.features ?? []).map((f) => [f, false, true] as [string, boolean, boolean]),
    ...(plans.data?.feeBps ? [["Kerbstall fee on payments", pct(plans.data.feeBps.free), pct(plans.data.feeBps.pro)] as [string, string, string]] : []),
  ];
  const cell = (v: boolean | string) => (typeof v === "string" ? <T v="small">{v}</T> : v ? <Check size={16} color={colors.accent} strokeWidth={2} accessibilityLabel="Included" /> : <Minus size={16} color={colors.ink3} strokeWidth={2} accessibilityLabel="Not included" />);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ height: 200, backgroundColor: colors.inverse }}>
        <SafeAreaView edges={["top"]} style={{ paddingHorizontal: 20, paddingTop: 8 }}>
          <IconButton icon={X} label="Close" onPress={() => router.back()} />
        </SafeAreaView>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Crown size={44} color={colors.surface} strokeWidth={1.5} /></View>
      </View>
      <Screen edges={[]} bottom={isPro ? <T tone="ink2" center>You're on Kerbstall Pro. Manage or cancel it in Settings.</T> : role === "owner" ? (
        <View style={{ gap: 6 }}>
          <Button testID="start-trial" title="Start 14-day free trial" loading={start.isPending} disabled={!price} onPress={() => start.mutate()} />
          <T v="caption" tone="ink3" center>Cancel any time in Settings</T>
        </View>
      ) : <T tone="ink2" center>Ask the owner to upgrade.</T>}>
        <View style={{ gap: 8, paddingTop: 16 }}>
          <Badge label="Pro" kind="solid" />
          <T v="title" style={{ fontSize: 26, lineHeight: 32 }}>Do more with Kerbstall Pro</T>
          <T tone="ink2">Your own domain, a team, more locations and memberships, with a weekly round-up of how you're doing.</T>
        </View>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
          <T v="display">{price ? money(price, currency) : " "}</T>
          <T v="small" tone="ink2" style={{ paddingBottom: 6 }}>per month</T>
        </View>
        <View style={{ backgroundColor: colors.white, borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 }} accessibilityRole="list">
          <View style={{ flexDirection: "row", paddingVertical: 10 }}>
            <T v="caption" tone="ink2" style={{ flex: 1 }}>Feature</T>
            <T v="caption" tone="ink2" style={{ width: 56, textAlign: "center" }}>Free</T>
            <T v="caption" style={{ width: 56, textAlign: "center", fontFamily: "Geist_600SemiBold" }}>Pro</T>
          </View>
          {rows.map(([name, free, pro]) => (
            <View key={name} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line }}>
              <T v="small" style={{ flex: 1 }}>{name}</T>
              <View style={{ width: 56, alignItems: "center" }}>{cell(free)}</View>
              <View style={{ width: 56, alignItems: "center" }}>{cell(pro)}</View>
            </View>
          ))}
        </View>
        {start.data === "failed" && <T v="small" tone="danger" accessibilityRole="alert">The payment did not go through. Try again.</T>}
        {start.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(start.error)}</T>}
      </Screen>
    </View>
  );
}
