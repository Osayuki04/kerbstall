import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { CalendarDays } from "lucide-react-native";
import { money, when, type Schemas } from "@plug/api-client";
import { Async, Badge, Button, Empty, Header, List, Photo, Row, Screen, Segmented, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";

const STATUS: Record<string, { label: string; kind: "positive" | "neutral" | "danger" | "warn" }> = {
  held: { label: "Waiting for payment", kind: "warn" },
  pending_payment: { label: "Waiting for payment", kind: "warn" },
  confirmed: { label: "Confirmed", kind: "positive" },
  completed: { label: "Done", kind: "neutral" },
  cancelled: { label: "Cancelled", kind: "neutral" },
  no_show: { label: "Missed", kind: "danger" },
};

const ORDER: Record<string, string> = { pending_payment: "Waiting for payment", paid: "Order placed", preparing: "Being made", ready: "Ready", out_for_delivery: "On the way", completed: "Collected", cancelled: "Cancelled", refunded: "Refunded" };

/** C14 Bookings: upcoming and past appointments, plus food orders. */
export default function Bookings() {
  const [tab, setTab] = useState<"upcoming" | "past" | "orders">("upcoming");
  const bookings = useQuery({ queryKey: ["my-bookings", tab], enabled: tab !== "orders", queryFn: () => unwrap(api.GET("/v1/bookings", { params: { query: { when: tab === "past" ? "past" : "upcoming" } } })) });
  const orders = useQuery({ queryKey: ["my-orders"], enabled: tab === "orders", queryFn: () => unwrap(api.GET("/v1/orders")) });
  const q = tab === "orders" ? orders : bookings;

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <Header title="Bookings" back={false} large />
      <Segmented options={[{ key: "upcoming", label: "Upcoming" }, { key: "past", label: "Past" }, { key: "orders", label: "Orders" }]} value={tab} onChange={setTab} />
      {tab === "orders" ? (
        <Async q={orders} empty={(l) => (l.length ? null : <Empty title="No orders yet" body="Food you order shows up here." action={<Button title="Find food near you" small onPress={() => router.push("/(customer)/food")} />} />)}>
          {(list) => (
            <List>
              {list.map((o) => (
                <Row key={o.id} title={o.business?.name} sub={`${o.summary} · ${money(o.total, o.currency)}`} right={<Badge label={ORDER[o.status ?? ""] ?? o.status ?? ""} kind={o.status === "ready" ? "positive" : "neutral"} />} onPress={() => router.push({ pathname: "/(customer)/order/[id]", params: { id: o.id! } })} />
              ))}
            </List>
          )}
        </Async>
      ) : (
        <Async q={bookings} empty={(l) => (l.length ? null : <Empty icon={CalendarDays} title={tab === "upcoming" ? "Nothing booked yet" : "No past bookings"} body={tab === "upcoming" ? "When you book something it will show here." : undefined} action={tab === "upcoming" ? <Button title="Explore" small onPress={() => router.push("/(customer)/(tabs)/explore")} /> : undefined} />)}>
          {(list) => <View style={{ gap: 12 }}>{list.map((b) => <BookingCard key={b.id} b={b} />)}</View>}
        </Async>
      )}
    </Screen>
  );
}

function BookingCard({ b }: { b: Schemas["BookingViewsBookingView"] }) {
  const s = STATUS[b.status ?? ""] ?? { label: b.status ?? "", kind: "neutral" as const };
  return (
    <List>
      <Row
        testID="booking-row"
        left={<Photo uri={b.business?.coverUrl} height={56} radius={12} style={{ width: 56 }} />}
        title={b.service?.name}
        sub={<View style={{ gap: 4 }}><T v="small" tone="ink2">{b.business?.name}</T><T v="small" tone="accent" style={{ fontFamily: "Geist_600SemiBold" }}>{when(b.start, b.business?.timezone)}</T></View>}
        right={<Badge label={s.label} kind={s.kind} />}
        onPress={() => router.push({ pathname: "/(customer)/booking/[id]", params: { id: b.id! } })}
      />
    </List>
  );
}
