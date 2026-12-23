import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Switch, View } from "react-native";
import { showError } from "@/components/biz";
import { Async, Card, Chip, Chips, Header, Screen, Stepper, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Automation = Schemas["AutomationServiceAutomationView"];
const CHANNEL: Record<string, string> = { sms: "Text", push: "App", email: "Email" };
const GROUPS = [
  { title: "Reminders", kinds: ["appointment_reminder_24h", "order_ready", "abandoned_booking_1h"] },
  { title: "Receipts and follow-up", kinds: ["receipt_sms_email", "review_request_3h", "rebook_reminder_6w"] },
];

/** What the customer gets, with the business's own name in it. Mirrors the server's message templates. */
function preview(kind: string, business: string, food: boolean, weeks: number): string {
  switch (kind) {
    case "appointment_reminder_24h": return `Reminder: Knotless braids with ${business} tomorrow at 1:30pm. Need to change it? kerbstall.com/m/4KD2`;
    case "order_ready": return `Your order from ${business} is ready. Collect from 6:15pm. Show code 4821.`;
    case "abandoned_booking_1h": return `You didn't finish booking with ${business}. Times go fast. Pick one again: kerbstall.com/b/x7Q`;
    case "receipt_sms_email": return food ? `Thanks for your order from ${business}. Paid £22.50. Collect Friday 6:15pm.` : `You're booked with ${business} on Thu 5 Dec at 1:30pm. Paid £20 deposit.`;
    case "review_request_3h": return `How was your visit to ${business}? Leave a quick review: kerbstall.com/r/9Ks`;
    case "rebook_reminder_6w": return `It's been ${weeks} weeks since your last visit to ${business}. Book again: kerbstall.com/${business.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    default: return "";
  }
}

/** B36 Automatic messages: reminders, receipts, review requests and rebook nudges, with the channels each goes on. */
export default function Automations() {
  const qc = useQueryClient();
  const { id, p, business, food } = useBiz();
  const key = ["automations", id];
  const list = useQuery({ queryKey: key, queryFn: () => unwrap(api.GET("/v1/business/{businessId}/automations", { params: p() })) });
  const [open, setOpen] = useState("appointment_reminder_24h");

  const save = useMutation({
    mutationFn: (v: { kind: string; enabled?: boolean; channels?: string[]; settings?: Record<string, unknown> }) =>
      unwrap(api.PATCH("/v1/business/{businessId}/automations/{kind}", { params: p({ kind: v.kind }), body: { enabled: v.enabled, channels: v.channels, settings: v.settings as never } })),
    onMutate: (v) => {
      const prev = qc.getQueryData<Automation[]>(key);
      qc.setQueryData<Automation[]>(key, prev?.map((a) => (a.kind === v.kind ? { ...a, ...(v.enabled !== undefined && { enabled: v.enabled }), ...(v.channels && { channels: v.channels }), ...(v.settings && { settings: { ...(a.settings as object), ...v.settings } as never }) } : a)));
      return { prev };
    },
    onError: (e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); showError(e); },
    onSuccess: (a) => qc.setQueryData<Automation[]>(key, (all) => all?.map((x) => (x.kind === a.kind ? a : x))),
  });

  return (
    <Screen>
      <Header title="Automatic messages" />
      <Async q={list}>
        {(all) => {
          const selected = all.find((a) => a.kind === open);
          const weeks = Number((selected?.settings as Record<string, unknown> | undefined)?.weeks ?? 6);
          return (
            <View style={{ gap: 16 }}>
              {GROUPS.map((g) => {
                const items = g.kinds.map((k) => all.find((a) => a.kind === k)).filter((a): a is Automation => !!a && (food || a.kind !== "order_ready") && (!food || a.kind !== "rebook_reminder_6w"));
                if (!items.length) return null;
                return (
                  <View key={g.title} style={{ gap: 8 }}>
                    <T v="caption" tone="ink3" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>{g.title}</T>
                    <Card style={{ paddingVertical: 4 }}>
                      {items.map((a, i) => (
                        <View key={a.kind} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: colors.line, paddingVertical: 12, gap: 10 }}>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                            <Pressable style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={`${a.title}. Show preview and channels`} onPress={() => setOpen(a.kind!)}>
                              <T v="bodyStrong">{a.title}</T>
                              <T v="caption" tone="ink2">{a.description}{a.sentLast30Days ? ` · ${a.sentLast30Days} sent this month` : ""}</T>
                            </Pressable>
                            <Switch accessibilityLabel={a.title} value={!!a.enabled} onValueChange={(v) => save.mutate({ kind: a.kind!, enabled: v })}
                              trackColor={{ true: colors.accent, false: colors.line }} thumbColor={colors.white} />
                          </View>
                          {open === a.kind && a.enabled && (
                            <View style={{ gap: 8 }}>
                              <Chips>{(a.allowedChannels ?? []).map((c) => {
                                const on = a.channels?.includes(c) ?? false;
                                const next = on ? (a.channels ?? []).filter((x) => x !== c) : [...(a.channels ?? []), c];
                                return <Chip key={c} label={CHANNEL[c] ?? c} on={on} onPress={() => next.length && save.mutate({ kind: a.kind!, channels: next })} />;
                              })}</Chips>
                              {a.kind === "rebook_reminder_6w" && (
                                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                                  <T v="small">After how many weeks</T>
                                  <Stepper label="Weeks before the rebook reminder" value={weeks} min={2} max={26} onChange={(w) => save.mutate({ kind: a.kind!, settings: { weeks: w } })} />
                                </View>
                              )}
                            </View>
                          )}
                        </View>
                      ))}
                    </Card>
                  </View>
                );
              })}
              {selected && (
                <Card>
                  <T v="small" tone="ink2">Preview · {selected.title}</T>
                  <View style={{ backgroundColor: colors.bg, borderRadius: 12, padding: 12 }}>
                    <T v="body">Kerbstall: {preview(selected.kind!, business?.name ?? "your business", food, weeks)}</T>
                  </View>
                </Card>
              )}
            </View>
          );
        }}
      </Async>
    </Screen>
  );
}
