import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { View } from "react-native";
import { BarChart3, CreditCard, Package, Tag } from "lucide-react-native";
import { money, when } from "@plug/api-client";
import { DarkCard, TabTitle } from "@/components/biz";
import { Async, Badge, Button, Empty, List, Row, Screen, Section, Stat, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

const PURPOSE: Record<string, string> = { deposit: "Deposit", balance: "Balance", full: "Payment", order: "Order", package: "Package", membership: "Membership", plan: "Kerbstall Pro", tip: "Tip" };

/** B20 Money: what is available, the next payout, this week against last, and every payment. */
export default function Money() {
  const { id, p, currency, timezone } = useBiz();
  const summary = useQuery({ queryKey: ["money", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/money", { params: p() })) });
  const tx = useInfiniteQuery({
    queryKey: ["transactions", id],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => unwrap(api.GET("/v1/business/{businessId}/transactions", { params: { ...p(), query: { cursor: pageParam, limit: 20 } } })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = tx.data?.pages.flatMap((pg) => pg.items ?? []) ?? [];
  const I = (Icon: typeof Tag) => <Icon size={20} color={colors.ink} strokeWidth={1.75} />;

  return (
    <Screen refreshing={summary.isRefetching} onRefresh={() => { void summary.refetch(); void tx.refetch(); }}>
      <TabTitle title="Money" />
      <Async q={summary}>
        {(m) => {
          const acct = m.accounts?.find((a) => a.payoutsEnabled) ?? m.accounts?.[0];
          return (
            <>
              <DarkCard>
                <T v="small" tone="white" style={{ opacity: 0.7 }}>Available</T>
                <T v="display" tone="white">{money(m.available, m.currency ?? currency)}</T>
                <T v="small" tone="white" style={{ opacity: 0.75 }}>
                  {m.nextPayout ? `${money(m.nextPayout.amount, m.currency)} arrives ${m.nextPayout.arrivalDate ? new Date(m.nextPayout.arrivalDate).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" }) : "soon"}` : acct ? `Paid out ${acct.payoutSchedule ?? "weekly"} to ${acct.bankName ?? "your bank"}${acct.bankLast4 ? ` •• ${acct.bankLast4}` : ""}` : "Add a payout account to get paid"}
                </T>
                {!acct?.payoutsEnabled && <Button small kind="quiet" title="Set up payouts" onPress={() => router.push("/(business)/payments")} style={{ alignSelf: "flex-start" }} />}
              </DarkCard>
              <View style={{ flexDirection: "row", gap: 12 }}>
                <Stat label="This week" value={money(m.thisWeek, m.currency)} sub={m.lastWeek ? `${money(m.lastWeek, m.currency)} last week` : undefined} />
                <Stat label="Today" value={money(m.today, m.currency)} />
              </View>
            </>
          );
        }}
      </Async>
      <List>
        <Row left={I(BarChart3)} title="Insights" onPress={() => router.push("/(business)/insights")} chevron />
        <Row left={I(CreditCard)} title="Payments and payouts" onPress={() => router.push("/(business)/payments")} chevron />
        <Row left={I(Tag)} title="Discount codes" onPress={() => router.push("/(business)/codes")} chevron />
        <Row left={I(Package)} title="Packages and memberships" onPress={() => router.push("/(business)/packages")} chevron />
      </List>
      <Section title="Activity">
        <Async q={{ ...tx, data: tx.data ? items : undefined }} empty={(d) => (d.length ? null : <Empty title="No payments yet" body="Deposits, orders and payouts will show here." />)}>
          {(d) => (
            <List>
              {d.map((t) => (
                <Row key={t.id} testID={`tx-${t.id}`}
                  title={PURPOSE[t.purpose ?? ""] ?? t.purpose ?? "Payment"}
                  sub={`${when(t.createdAt, timezone)}${t.method ? ` · ${t.method.replace(/_/g, " ")}` : ""}`}
                  right={<View style={{ alignItems: "flex-end", gap: 2 }}>
                    <T v="bodyStrong">{money(t.amount, t.currency)}</T>
                    {t.refundedAmount ? <Badge kind="neutral" label="Refunded" /> : t.status !== "succeeded" ? <Badge kind={t.status === "failed" ? "danger" : "warn"} label={t.status ?? ""} /> : null}
                  </View>}
                  onPress={() => router.push({ pathname: "/(business)/transaction/[id]", params: { id: t.id! } })}
                />
              ))}
            </List>
          )}
        </Async>
        {tx.hasNextPage && <Button kind="secondary" small title="Show more" loading={tx.isFetchingNextPage} onPress={() => void tx.fetchNextPage()} />}
      </Section>
    </Screen>
  );
}
