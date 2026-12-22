import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { money } from "@plug/api-client";
import { Bars, Meter } from "@/components/biz";
import { Async, Card, Header, Screen, Segmented, Stat, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Period = "week" | "month" | "year";
const signed = (n: number, unit = "") => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n)}${unit}`;

/** B22 Insights: bookings and repeat clients against last period, busiest days, where bookings come from. */
export default function Insights() {
  const { id, p, food, currency } = useBiz();
  const [period, setPeriod] = useState<Period>("month");
  const q = useQuery({
    queryKey: ["insights", id, period],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/insights", { params: { ...p(), query: { period } } })),
    placeholderData: (prev) => prev,
  });
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Header title="Insights" />
      <Segmented<Period> options={[{ key: "week", label: "Week" }, { key: "month", label: "Month" }, { key: "year", label: "Year" }]} value={period} onChange={setPeriod} />
      <Async q={q}>
        {(d) => {
          const count = food ? d.orders ?? 0 : d.bookings ?? 0;
          const change = food ? d.ordersChange ?? 0 : d.bookingsChange ?? 0;
          return (
            <>
              <View style={{ flexDirection: "row", gap: 12 }}>
                <Stat label={food ? "Orders" : "Bookings"} value={String(count)} sub={`${signed(change)} vs ${d.previousLabel}`} />
                <Stat label="Repeat clients" value={`${d.repeatPercent ?? 0}%`} sub={`${signed(d.repeatChangePoints ?? 0, " pts")}`} />
              </View>
              <Stat label="Takings" value={money(d.takings, d.currency ?? currency)} sub={`${money(d.previousTakings, d.currency ?? currency)} in ${d.previousLabel}`} />
              <Card>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <T v="heading">Busiest days</T>
                  <T v="small" tone="ink2">{d.periodLabel}</T>
                </View>
                <Bars data={(d.busiestDays ?? []).map((b) => ({ key: b.key ?? "", label: b.label ?? "", count: b.count ?? 0 }))} />
                {d.busiestDay && <T v="small" tone="ink2">{d.busiestDay} is your busiest day.</T>}
              </Card>
              <Card>
                <T v="heading">Where {food ? "orders" : "bookings"} come from</T>
                {(d.sources ?? []).map((s) => (
                  <View key={s.key} style={{ gap: 6, paddingTop: 6 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <T v="small">{s.label}</T>
                      <T v="small" style={{ fontFamily: "DMSans_600SemiBold" }}>{s.percent ?? 0}%</T>
                    </View>
                    <Meter value={s.percent ?? 0} />
                  </View>
                ))}
              </Card>
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
