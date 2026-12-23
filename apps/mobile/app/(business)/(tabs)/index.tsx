import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, Share, View } from "react-native";
import { Bell, CalendarOff, ChevronRight, Plus, Share2, Sparkles } from "lucide-react-native";
import { money, time } from "@plug/api-client";
import { Async, Avatar, Badge, Button, Card, Empty, IconButton, List, Row, Screen, Section, Stat, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { config } from "@/lib/config";
import { useSession } from "@/stores/session";

type Booking = Schemas["BookingViewsBookingView"];

const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };

/** B11 Today: the day's numbers, quick actions and the schedule. Food sellers see their live drop instead. */
export default function Today() {
  const { id, business, food, p, currency, timezone, can } = useBiz();
  const me = useSession((s) => s.me);
  const today = useQuery({ queryKey: ["today", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/today", { params: p() })), enabled: !!id && !food });
  const requests = useQuery({ queryKey: ["requests", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/booking-requests", { params: p() })), enabled: !!id && !food });
  const moneyQ = useQuery({ queryKey: ["money", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/money", { params: p() })), enabled: !!id && can("payouts") });
  const badges = useQuery({ queryKey: ["badges"], queryFn: () => unwrap(api.GET("/v1/me/badges")) as Promise<{ notifications?: number }>, refetchInterval: 30_000 });
  const url = `${config.webUrl}/${business?.slug ?? ""}`;
  const share = () => void Share.share({ message: `${food ? "Order from" : "Book with"} ${business?.name}: ${url}`, url });
  const notLive = business && business.status !== "live";

  const refresh = () => { void today.refetch(); void requests.refetch(); void moneyQ.refetch(); };

  return (
    <Screen refreshing={today.isRefetching} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12 }}>
        <View style={{ flex: 1 }}>
          <T v="small" tone="ink2">{greeting()}, {me?.name?.split(" ")[0]}</T>
          <T v="title" lines={1}>{business?.name ?? " "}</T>
        </View>
        <View>
          <IconButton icon={Bell} label="Notifications" onPress={() => router.push("/notifications")} />
          {!!badges.data?.notifications && <View style={{ position: "absolute", top: 8, right: 9, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.white }} />}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="More" testID="open-more" onPress={() => router.push("/(business)/more")}>
          <Avatar name={business?.name} src={business?.logoUrl} size={44} />
        </Pressable>
      </View>

      {notLive && (
        <Card tint onPress={() => router.push("/(business-onboarding)/review")}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">{business.status === "in_review" ? "We're checking your details" : "Finish setting up"}</T>
              <T v="small" tone="ink2">Your page goes public once you are live.</T>
            </View>
            <ChevronRight size={18} color={colors.ink2} strokeWidth={1.75} />
          </View>
        </Card>
      )}

      {food ? <FoodToday /> : (
        <>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Stat label="Today" value={money(today.data?.value, currency)} sub={`${today.data?.bookings ?? 0} bookings`} />
            {can("payouts") && <Stat label="This week" value={money(moneyQ.data?.thisWeek, currency)} sub={moneyQ.data?.lastWeek ? `${money(moneyQ.data.lastWeek, currency)} last week` : undefined} />}
          </View>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Button title="Block time" kind="secondary" icon={CalendarOff} style={{ flex: 1 }} onPress={() => router.push({ pathname: "/(business)/(tabs)/calendar", params: { block: "1" } })} />
            <Button title="Share link" kind="secondary" icon={Share2} style={{ flex: 1 }} onPress={share} />
          </View>
          {(requests.data?.length ?? 0) > 0 && (
            <Card onPress={() => router.push("/(business)/requests")}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Badge label={`${requests.data!.length} new`} />
                <T v="bodyStrong" style={{ flex: 1 }}>Booking requests waiting</T>
                <ChevronRight size={18} color={colors.ink2} strokeWidth={1.75} />
              </View>
            </Card>
          )}
          <Section title="Schedule" action={<IconButton icon={Plus} label="Add a booking" onPress={() => router.push("/(business)/add-booking")} size={36} />}>
            <Async q={today} empty={(d) => (d.schedule?.length ? null : <Empty icon={Sparkles} title="Nothing booked today" body="Share your link so clients can book." />)}>
              {(d) => (
                <List>
                  {(d.schedule ?? []).map((b) => <ScheduleRow key={b.id} b={b} tz={timezone} next={b.id === d.nextUp?.id} />)}
                </List>
              )}
            </Async>
          </Section>
        </>
      )}
    </Screen>
  );
}

function ScheduleRow({ b, tz, next }: { b: Booking; tz: string; next: boolean }) {
  const label = b.status === "pending_payment" ? "Awaiting payment" : b.status === "completed" ? "Done" : b.status === "no_show" ? "No-show" : next ? "Next" : undefined;
  return (
    <Row
      testID={`booking-${b.id}`}
      left={<View style={{ width: 56 }}><T v="bodyStrong">{time(b.start, tz)}</T><T v="caption" tone="ink3">{time(b.end, tz)}</T></View>}
      title={b.customer?.name ?? "Client"}
      sub={[b.service?.name, b.staff?.name].filter(Boolean).join(" · ")}
      right={label ? <Badge label={label} kind={b.status === "pending_payment" ? "warn" : b.status === "no_show" ? "danger" : "positive"} /> : undefined}
      onPress={() => router.push({ pathname: "/(business)/appointment/[id]", params: { id: b.id! } })}
      chevron
    />
  );
}

/** Today for food sellers: the current drop, plates left, and what needs doing. */
function FoodToday() {
  const { id, p, currency, timezone } = useBiz();
  const drops = useQuery({ queryKey: ["drops", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/drops", { params: p() })) });
  const current = (drops.data ?? []).find((d) => d.status === "live") ?? (drops.data ?? []).find((d) => d.status === "draft");
  const board = useQuery({
    queryKey: ["board", id, current?.id],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/orders/board", { params: { ...p(), query: { dropId: current!.id! } } })),
    enabled: !!current?.id,
    refetchInterval: 20_000,
  });
  const b = board.data;
  return (
    <>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Stat label="Orders" value={String(current?.summary?.orders ?? 0)} sub={`${current?.summary?.platesSold ?? 0} plates`} />
        <Stat label="Takings" value={money(current?.summary?.takings, currency)} sub={current?.title ?? "No drop yet"} />
      </View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Button title="New drop" kind="secondary" icon={Plus} style={{ flex: 1 }} onPress={() => router.push("/(business)/drops/new")} />
        <Button title="Share drop" kind="secondary" icon={Share2} style={{ flex: 1 }} disabled={!current} onPress={() => current && router.push({ pathname: "/(business)/share-story", params: { dropId: current.id! } })} />
      </View>
      <Async q={drops} empty={() => (current ? null : <Empty icon={Sparkles} title="No drop yet" body="Put up a menu with how many plates you'll make. Followers get told when it goes live." action={<Button small title="Create a drop" onPress={() => router.push("/(business)/drops/new")} />} />)}>
        {() => current && (
          <Section title={current.title ?? "Your drop"} action={<T v="small" tone="ink2">{current.orderCutoff ? `Cut-off ${time(current.orderCutoff, timezone)}` : ""}</T>}>
            <List>
              <Row title="New orders" right={String(b?.newOrders?.length ?? 0)} onPress={() => router.push("/(business)/(tabs)/orders")} chevron />
              <Row title="Preparing" right={String(b?.preparing?.length ?? 0)} onPress={() => router.push("/(business)/(tabs)/orders")} chevron />
              <Row title="Ready to collect" right={String(b?.ready?.length ?? 0)} onPress={() => router.push("/(business)/(tabs)/orders")} chevron />
              <Row title="Collection and delivery" sub="Slots and caps" onPress={() => router.push({ pathname: "/(business)/drops/fulfilment", params: { dropId: current.id! } })} chevron />
            </List>
            {(b?.itemsLeft?.length ?? 0) > 0 && (
              <List>
                {b!.itemsLeft!.map((i) => <Row key={i.productId} title={i.name ?? ""} right={i.soldOut ? <Badge kind="solid" label="Sold out" /> : `${i.qtyLeft} left`} />)}
              </List>
            )}
          </Section>
        )}
      </Async>
    </>
  );
}
