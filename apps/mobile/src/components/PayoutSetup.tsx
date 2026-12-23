import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, TextInput, View } from "react-native";
import { Landmark, Search, X } from "lucide-react-native";
import { errorText } from "./biz";
import { Badge, Button, Chip, Field, IconButton, List, Row, T, colors } from "./ui";
import { api, unwrap } from "@/lib/api";
import { PROVIDER_LABEL, useAccounts, useBiz } from "@/lib/biz";

/**
 * Connects where payouts go. UK: Stripe's hosted onboarding (it collects the bank and checks the person).
 * Nigeria and Ghana: choose Paystack or Flutterwave, pick the bank and enter the account number; the provider
 * resolves the account name.
 */
export function PayoutSetup({ onConnected }: { onConnected?: () => void }) {
  const qc = useQueryClient();
  const { id, p } = useBiz();
  const accounts = useAccounts();
  const allowed = accounts.data?.allowedProviders ?? [];
  const local = allowed.filter((a) => a !== "stripe");
  const [provider, setProvider] = useState<string | null>(null);
  const chosen = provider ?? local[0] ?? null;
  const [bank, setBank] = useState<{ code?: string; name?: string } | null>(null);
  const [number, setNumber] = useState("");
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState("");

  const banks = useQuery({
    queryKey: ["banks", id, chosen],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/payments/banks", { params: { ...p(), query: { provider: chosen! } } })),
    enabled: !!chosen && chosen !== "stripe",
    staleTime: 3_600_000,
  });
  const filtered = useMemo(() => (banks.data ?? []).filter((b) => (b.name ?? "").toLowerCase().includes(q.toLowerCase())), [banks.data, q]);

  const done = () => { void qc.invalidateQueries({ queryKey: ["accounts", id] }); void qc.invalidateQueries({ queryKey: ["verification"] }); onConnected?.(); };

  const stripe = useMutation({
    mutationFn: async () => {
      const back = Linking.createURL("payouts/return");
      const r = await unwrap(api.POST("/v1/business/{businessId}/payments/accounts", { params: p(), body: { provider: "stripe", returnUrl: back } }));
      if (r.onboardingUrl) await WebBrowser.openAuthSessionAsync(r.onboardingUrl, back);
    },
    onSuccess: done,
  });
  const local$ = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/payments/accounts", { params: p(), body: { provider: chosen!, bankCode: bank!.code, accountNumber: number.replace(/\D/g, "") } })),
    onSuccess: done,
  });

  if (accounts.isLoading) return <T tone="ink2">Loading</T>;
  const connected = (accounts.data?.accounts ?? []).filter((a) => a.status !== "disabled");

  return (
    <View style={{ gap: 14 }}>
      {connected.length > 0 && (
        <List>
          {connected.map((a) => (
            <Row key={a.provider} left={<Landmark size={20} color={colors.ink} strokeWidth={1.75} />}
              title={a.bankName ? `${a.bankName} •• ${a.bankLast4 ?? ""}` : PROVIDER_LABEL[a.provider ?? ""] ?? a.provider}
              sub={a.payoutsEnabled ? `Payouts on · ${a.payoutSchedule ?? "weekly"}` : "Waiting for the provider to finish checks"}
              right={<Badge label={a.payoutsEnabled ? "Connected" : "Pending"} kind={a.payoutsEnabled ? "positive" : "warn"} />} />
          ))}
        </List>
      )}

      {allowed.includes("stripe") && (
        <View style={{ gap: 8 }}>
          <T v="small" tone="ink2">Stripe asks for your bank details and checks them. It takes about five minutes.</T>
          <Button testID="connect-stripe" title={connected.some((a) => a.provider === "stripe") ? "Update bank details" : "Connect with Stripe"} kind={connected.length ? "secondary" : "primary"} loading={stripe.isPending} onPress={() => stripe.mutate()} />
          {stripe.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(stripe.error)}</T>}
        </View>
      )}

      {local.length > 0 && (
        <View style={{ gap: 12 }}>
          {local.length > 1 && (
            <View style={{ flexDirection: "row", gap: 8 }}>
              {local.map((l) => <Chip key={l} label={PROVIDER_LABEL[l] ?? l} on={chosen === l} onPress={() => { setProvider(l); setBank(null); }} />)}
            </View>
          )}
          <View style={{ gap: 6 }}>
            <T v="small" tone="ink2">Bank</T>
            <Pressable accessibilityRole="button" accessibilityLabel={bank?.name ? `Bank, ${bank.name}` : "Choose your bank"} onPress={() => setPicking(true)}
              style={{ height: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 16, justifyContent: "center" }}>
              <T tone={bank ? "ink" : "ink3"}>{bank?.name ?? "Choose your bank"}</T>
            </Pressable>
          </View>
          <Field testID="account-number" label="Account number" value={number} onChangeText={setNumber} keyboardType="number-pad" maxLength={20} />
          <Button testID="save-account" title="Save account" kind={connected.length ? "secondary" : "primary"} disabled={!bank || number.replace(/\D/g, "").length < 6} loading={local$.isPending} onPress={() => local$.mutate()} />
          {local$.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(local$.error)}</T>}
        </View>
      )}

      <Modal visible={picking} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPicking(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg, padding: 20, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <T v="heading">Choose your bank</T>
            <IconButton icon={X} label="Close" onPress={() => setPicking(false)} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 14 }}>
            <Search size={18} color={colors.ink3} strokeWidth={1.75} />
            <TextInput accessibilityLabel="Search banks" value={q} onChangeText={setQ} placeholder="Search banks" placeholderTextColor={colors.ink3} style={{ flex: 1, height: 46, fontFamily: "Geist_400Regular", fontSize: 15, color: colors.ink }} />
          </View>
          <FlatList data={filtered} keyExtractor={(b) => b.code ?? b.name ?? ""} renderItem={({ item }) => (
            <Pressable accessibilityRole="button" onPress={() => { setBank(item); setPicking(false); }} style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <T>{item.name}</T>
            </Pressable>
          )} ListEmptyComponent={<T tone="ink2">{banks.isLoading ? "Loading banks" : "No banks match"}</T>} />
        </View>
      </Modal>
    </View>
  );
}
