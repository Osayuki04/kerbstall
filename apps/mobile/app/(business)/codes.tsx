import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Switch, View } from "react-native";
import { Tag } from "lucide-react-native";
import { money } from "@plug/api-client";
import { TabTitle, errorText, showError } from "@/components/biz";
import { Async, Button, Card, Chip, Chips, Empty, Field, Header, Screen, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { addDays, at, dayTitle, todayIn } from "@/lib/tz";

type Code = Schemas["PromotionServiceCodeView"];
type Audience = "first_visit" | "everyone" | "followers";
const AUDIENCE: { key: Audience; label: string }[] = [
  { key: "first_visit", label: "First visit only" },
  { key: "everyone", label: "Everyone" },
  { key: "followers", label: "Followers" },
];
const ENDS = [7, 14, 30, 90];

/** B38 Discount codes: switch codes on and off, and make a new one. */
export default function Codes() {
  const qc = useQueryClient();
  const { id, p, currency, timezone } = useBiz();
  const key = ["codes", id];
  const codes = useQuery({ queryKey: key, queryFn: () => unwrap(api.GET("/v1/business/{businessId}/discount-codes", { params: p() })) });
  const prefill = useLocalSearchParams<{ code?: string; percent?: string }>();
  const [adding, setAdding] = useState(!!prefill.code);

  const toggle = useMutation({
    mutationFn: (v: { id: string; active: boolean }) => unwrap(api.PATCH("/v1/business/{businessId}/discount-codes/{id}", { params: p({ id: v.id }), body: { active: v.active } })),
    onMutate: (v) => { const prev = qc.getQueryData<Code[]>(key); qc.setQueryData<Code[]>(key, prev?.map((c) => (c.id === v.id ? { ...c, active: v.active } : c))); return { prev }; },
    onError: (e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); showError(e); },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  const describe = (c: Code) => {
    const off = c.type === "percent" ? `${c.value}% off` : `${money(c.value, currency)} off`;
    const parts = [off + (c.minSpend ? ` over ${money(c.minSpend, currency)}` : "") + (c.audience === "first_visit" ? " a first visit" : c.audience === "followers" ? " for followers" : "")];
    if (c.endsAt) parts.push(new Date(c.endsAt) < new Date() ? "ended" : `ends ${dayTitle(c.endsAt.slice(0, 10))}`);
    parts.push(`used ${c.uses ?? 0} ${c.uses === 1 ? "time" : "times"}${c.maxUses ? ` of ${c.maxUses}` : ""}`);
    return parts.join(" · ");
  };

  return (
    <Screen>
      <Header />
      <TabTitle title="Discount codes" onAdd={() => setAdding(true)} addLabel="New code" />
      <Async q={codes} empty={(d) => (d.length || adding ? null : <Empty icon={Tag} title="No codes yet" body="Make a code to share in your story, like 10% off a first visit." action={<Button small title="New code" onPress={() => setAdding(true)} />} />)}>
        {(d) => d.length ? (
          <Card style={{ paddingVertical: 4 }}>
            {d.map((c, i) => (
              <View key={c.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">{c.code}</T>
                  <T v="caption" tone="ink2">{describe(c)}</T>
                </View>
                <Switch accessibilityLabel={`${c.code} on`} value={!!c.active} onValueChange={(v) => toggle.mutate({ id: c.id!, active: v })} trackColor={{ true: colors.accent, false: colors.line }} thumbColor={colors.white} />
              </View>
            ))}
          </Card>
        ) : null}
      </Async>
      {(adding || (codes.data && !codes.data.length)) && <NewCode initialCode={prefill.code} initialPercent={prefill.percent} today={todayIn(timezone)} timezone={timezone} currency={currency} onDone={() => { setAdding(false); void qc.invalidateQueries({ queryKey: key }); }} />}
    </Screen>
  );
}

function NewCode({ initialCode, initialPercent, today, timezone, currency, onDone }: { initialCode?: string; initialPercent?: string; today: string; timezone: string; currency: string; onDone: () => void }) {
  const { p } = useBiz();
  const symbol = money(0, currency).replace(/[\d.,\s]/g, "");
  const [code, setCode] = useState((initialCode ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""));
  const [kind, setKind] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState(initialPercent ?? "15");
  const [minSpend, setMinSpend] = useState("");
  const [audience, setAudience] = useState<Audience>("first_visit");
  const [ends, setEnds] = useState<number | null>(30);
  const [maxUses, setMaxUses] = useState("");

  const n = Number(value);
  const valid = /^[A-Z0-9]{3,20}$/.test(code) && n > 0 && (kind === "fixed" || n <= 100);
  const create = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/discount-codes", { params: p(), body: {
      code, type: kind, value: kind === "percent" ? Math.round(n) : Math.round(n * 100),
      minSpend: minSpend ? Math.round(Number(minSpend) * 100) : undefined,
      audience, appliesTo: "all", active: true,
      endsAt: ends ? at(addDays(today, ends), 23 * 60 + 59, timezone) : undefined,
      maxUses: maxUses ? Number(maxUses) : undefined,
    } })),
    onSuccess: onDone,
  });

  return (
    <Card>
      <T v="heading">New code</T>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}><Field label="Code" value={code} onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, ""))} autoCapitalize="characters" placeholder="BRAIDS15" maxLength={20} /></View>
        <View style={{ flex: 1 }}><Field label={kind === "percent" ? "Discount (%)" : `Discount (${symbol})`} value={value} onChangeText={(v) => setValue(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" /></View>
      </View>
      <Chips>
        <Chip label="Percentage" on={kind === "percent"} onPress={() => setKind("percent")} />
        <Chip label="Money off" on={kind === "fixed"} onPress={() => setKind("fixed")} />
      </Chips>
      <Chips>{AUDIENCE.map((a) => <Chip key={a.key} label={a.label} on={audience === a.key} onPress={() => setAudience(a.key)} />)}</Chips>
      <T v="small" tone="ink2">Ends</T>
      <Chips>
        {ENDS.map((d) => <Chip key={d} label={dayTitle(addDays(today, d))} on={ends === d} onPress={() => setEnds(d)} />)}
        <Chip label="No end date" on={ends === null} onPress={() => setEnds(null)} />
      </Chips>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}><Field label="Minimum spend" value={minSpend} onChangeText={(v) => setMinSpend(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" placeholder="None" /></View>
        <View style={{ flex: 1 }}><Field label="Most uses" value={maxUses} onChangeText={(v) => setMaxUses(v.replace(/\D/g, ""))} keyboardType="number-pad" placeholder="No limit" /></View>
      </View>
      {create.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(create.error)}</T>}
      <Button title="Create code" disabled={!valid} loading={create.isPending} onPress={() => create.mutate()} />
    </Card>
  );
}
