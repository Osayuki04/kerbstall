import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Switch, View } from "react-native";
import { Scissors } from "lucide-react-native";
import { duration, money } from "@plug/api-client";
import { TabTitle, showError } from "@/components/biz";
import { Async, Chip, Chips, Empty, Header, List, Photo, Row, Screen, Section, T, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

const NOTICE = [{ m: 0, l: "Any time" }, { m: 120, l: "2 hours" }, { m: 720, l: "12 hours" }, { m: 1440, l: "1 day" }, { m: 2880, l: "2 days" }];
const AHEAD = [14, 30, 60, 90, 180];
const FREE_CANCEL = [0, 12, 24, 48, 72];

/** B16 Services: every service with an on/off switch, and the booking rules that apply to all of them. */
export default function Services() {
  const qc = useQueryClient();
  const { id, p, business, refetch, role } = useBiz();
  const q = useQuery({ queryKey: ["services", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/services", { params: p() })) });
  const toggle = useMutation({
    mutationFn: ({ serviceId, active }: { serviceId: string; active: boolean }) => unwrap(api.PATCH("/v1/business/{businessId}/services/{serviceId}", { params: p({ serviceId }), body: { active } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["services", id] }),
    onError: showError,
  });
  const policy = (business?.cancellationPolicy ?? {}) as Record<string, unknown>;
  const [rules, setRules] = useState({ minNoticeMinutes: 120, maxAdvanceDays: 60, freeCancelHours: 24, noShowKeepsDeposit: true });
  useEffect(() => {
    if (!business) return;
    setRules({
      minNoticeMinutes: business.minNoticeMinutes ?? 120,
      maxAdvanceDays: business.maxAdvanceDays ?? 60,
      freeCancelHours: Number(policy.freeCancelHours ?? 24),
      noShowKeepsDeposit: policy.noShowKeepsDeposit !== false,
    });
  }, [business]);
  const save = useMutation({
    mutationFn: (r: typeof rules) => unwrap(api.PUT("/v1/business/{businessId}/policies", { params: p(), body: r })),
    onSuccess: () => void refetch(),
    onError: showError,
  });
  const set = (patch: Partial<typeof rules>) => { const next = { ...rules, ...patch }; setRules(next); save.mutate(next); };

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Header />
      <TabTitle title="Services" onAdd={() => router.push({ pathname: "/(business)/services/[id]", params: { id: "new" } })} addLabel="Add a service" />
      <Async q={q} empty={(d) => (d.length ? null : <Empty icon={Scissors} title="No services yet" body="Add what you offer with a price and how long it takes." />)}>
        {(d) => (
          <List>
            {d.map((s) => (
              <Row key={s.id} testID={`service-${s.id}`}
                left={<Photo uri={s.photos?.[0]} height={44} radius={10} style={{ width: 44 }} />}
                title={s.name ?? ""}
                sub={`${s.priceFrom ? "from " : ""}${money(s.price, s.currency)} · ${duration(s.durationMin)}${s.deposit ? ` · ${money(s.deposit, s.currency)} deposit` : ""}`}
                right={<Switch accessibilityLabel={`${s.name} bookable`} value={s.active !== false} onValueChange={(v) => toggle.mutate({ serviceId: s.id!, active: v })} trackColor={{ true: colors.accent, false: colors.line }} thumbColor={colors.white} />}
                onPress={() => router.push({ pathname: "/(business)/services/[id]", params: { id: s.id! } })}
              />
            ))}
          </List>
        )}
      </Async>
      {role === "owner" && (
        <Section title="Booking rules">
          <View style={{ gap: 8 }}>
            <T v="small" tone="ink2">Shortest notice</T>
            <Chips>{NOTICE.map((n) => <Chip key={n.m} label={n.l} on={rules.minNoticeMinutes === n.m} onPress={() => set({ minNoticeMinutes: n.m })} />)}</Chips>
            <T v="small" tone="ink2">How far ahead</T>
            <Chips>{AHEAD.map((d) => <Chip key={d} label={`${d} days`} on={rules.maxAdvanceDays === d} onPress={() => set({ maxAdvanceDays: d })} />)}</Chips>
            <T v="small" tone="ink2">Free cancellation</T>
            <Chips>{FREE_CANCEL.map((h) => <Chip key={h} label={h === 0 ? "None" : `${h} hours before`} on={rules.freeCancelHours === h} onPress={() => set({ freeCancelHours: h })} />)}</Chips>
          </View>
          <List>
            <Toggle label="Keep the deposit on a no-show" value={rules.noShowKeepsDeposit} onChange={(v) => set({ noShowKeepsDeposit: v })} />
          </List>
        </Section>
      )}
    </Screen>
  );
}
