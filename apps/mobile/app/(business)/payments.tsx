import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { Banknote, Landmark, X } from "lucide-react-native";
import { showError } from "@/components/biz";
import { PayoutSetup } from "@/components/PayoutSetup";
import { Async, Badge, Card, Chip, Chips, Header, IconButton, LinkText, Row, Screen, T, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { PROVIDER_LABEL, useAccounts, useBiz } from "@/lib/biz";

const COUNTRIES = [
  { key: "GB", label: "United Kingdom", short: "the UK" },
  { key: "NG", label: "Nigeria", short: "Nigeria" },
  { key: "GH", label: "Ghana", short: "Ghana" },
];
const PROVIDERS: Record<string, { key: string; sub: string }[]> = {
  GB: [{ key: "stripe", sub: "Cards, Apple Pay and Google Pay" }],
  NG: [{ key: "paystack", sub: "Cards, bank transfer and USSD" }, { key: "flutterwave", sub: "Cards, bank transfer and mobile money" }],
  GH: [{ key: "paystack", sub: "Cards and mobile money" }, { key: "flutterwave", sub: "Cards and mobile money" }],
};

function Initial({ name }: { name: string }) {
  return (
    <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
      <T v="bodyStrong">{name.slice(0, 1)}</T>
    </View>
  );
}

/** B37 Payments: providers for the business's country, pay by bank, the payout account and cash. */
export default function Payments() {
  const qc = useQueryClient();
  const { id, p, business, refetch } = useBiz();
  const accounts = useAccounts();
  const home = accounts.data?.country ?? business?.country ?? "GB";
  const [shown, setShown] = useState(home);
  const [setup, setSetup] = useState(false);

  const refresh = () => { void qc.invalidateQueries({ queryKey: ["accounts", id] }); void qc.invalidateQueries({ queryKey: ["money", id] }); };
  const payByBank = useMutation({
    mutationFn: (enabled: boolean) => unwrap(api.PUT("/v1/business/{businessId}/payments/pay-by-bank", { params: p(), body: { enabled } })),
    onSuccess: refresh,
    onError: showError,
  });
  const cash = useMutation({
    mutationFn: (cashEnabled: boolean) => unwrap(api.PUT("/v1/business/{businessId}/policies", { params: p(), body: { cashEnabled } })),
    onSuccess: () => { refresh(); void refetch(); },
    onError: showError,
  });

  return (
    <Screen>
      <Header title="Payments" />
      <Async q={accounts}>
        {(a) => {
          const connected = a.accounts.filter((x) => x.status !== "disabled");
          const byProvider = (k: string) => connected.find((x) => x.provider === k);
          const stripe = byProvider("stripe");
          const payout = connected.find((x) => x.payoutsEnabled) ?? connected[0];
          const cashOn = cash.isPending ? !!cash.variables : a.cashEnabled;
          const other = COUNTRIES.find((c) => c.key === shown && c.key !== home);
          return (
            <View style={{ gap: 16 }}>
              <T v="small" tone="ink2">Where is your business based?</T>
              <Chips>{COUNTRIES.map((c) => <Chip key={c.key} label={c.label} on={shown === c.key} onPress={() => setShown(c.key)} />)}</Chips>

              <T v="caption" tone="ink3" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>Payment providers for {COUNTRIES.find((c) => c.key === home)?.short}</T>
              <Card style={{ paddingVertical: 4 }}>
                {(PROVIDERS[home] ?? []).map((pv) => {
                  const acct = byProvider(pv.key);
                  return (
                    <Row key={pv.key} left={<Initial name={PROVIDER_LABEL[pv.key] ?? pv.key} />} title={PROVIDER_LABEL[pv.key] ?? pv.key} sub={pv.sub}
                      right={acct ? <Badge label={acct.chargesEnabled ? "Connected" : "Finishing set-up"} kind={acct.chargesEnabled ? "positive" : "warn"} /> : <LinkText label="Connect" onPress={() => setSetup(true)} />}
                      onPress={acct ? undefined : () => setSetup(true)} />
                  );
                })}
                {home === "GB" && (
                  <Row left={<Initial name="Pay by bank" />} title="Pay by bank" sub="Instant bank transfer, lower fees"
                    right={stripe ? (
                      stripe.payByBankEnabled ? <Badge label="On" /> : <LinkText label="Turn on" onPress={() => payByBank.mutate(true)} />
                    ) : <T v="caption" tone="ink3">Connect Stripe first</T>}
                    onPress={stripe?.payByBankEnabled ? () => payByBank.mutate(false) : undefined} />
                )}
              </Card>

              {other && (
                <>
                  <T v="caption" tone="ink3" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>In {other.short} we use</T>
                  <Card style={{ paddingVertical: 4 }}>
                    {(PROVIDERS[other.key] ?? []).map((pv) => (
                      <Row key={pv.key} left={<Initial name={PROVIDER_LABEL[pv.key] ?? pv.key} />} title={PROVIDER_LABEL[pv.key] ?? pv.key} sub={pv.sub} right={<Badge kind="neutral" label="Available" />} />
                    ))}
                  </Card>
                  <T v="caption" tone="ink3">Your country is set when you sign up, because it decides your currency. To trade in {other.short}, set up a separate business there.</T>
                </>
              )}

              <Card style={{ paddingVertical: 4 }}>
                <Row left={<Landmark size={20} color={colors.ink} strokeWidth={1.75} />} title="Payout account"
                  sub={payout ? [payout.bankName && `${payout.bankName} •• ${payout.bankLast4 ?? ""}`, payout.payoutSchedule].filter(Boolean).join(" · ") || PROVIDER_LABEL[payout.provider ?? ""] : "Not set up yet"}
                  onPress={() => setSetup(true)} chevron />
                <View style={{ height: 1, backgroundColor: colors.line }} />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Banknote size={20} color={colors.ink} strokeWidth={1.75} />
                  <View style={{ flex: 1 }}><Toggle label={business?.tabs === "food" ? "Accept cash on collection" : "Accept cash at appointment"} value={!!cashOn} onChange={(v) => cash.mutate(v)} /></View>
                </View>
              </Card>
            </View>
          );
        }}
      </Async>

      <Modal visible={setup} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSetup(false)}>
        <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, gap: 14 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <T v="heading">Get paid</T>
            <IconButton icon={X} label="Close" onPress={() => setSetup(false)} />
          </View>
          <PayoutSetup onConnected={() => { refresh(); setSetup(false); }} />
        </ScrollView>
      </Modal>
    </Screen>
  );
}
