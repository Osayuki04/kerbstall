import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { Bell, Search } from "lucide-react-native";
import { Async, Chip, Chips, Empty, IconButton, LinkText, List, Screen, Section, Skeleton, T, colors } from "@/components/ui";
import { BusinessRow, DropTile } from "@/components/cards";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/stores/session";

/** C08 Home: greeting, search, categories, today's drops near you, book a service, book again. */
export default function Home() {
  const me = useSession((s) => s.me);
  const where = me?.homeLat != null ? { lat: me.homeLat, lng: me.homeLng } : {};
  const home = useQuery({ queryKey: ["home", where], queryFn: () => unwrap(api.GET("/v1/public/home", { params: { query: { ...where, country: me?.country ?? "GB" } } })) });
  const badges = useQuery({ queryKey: ["badges"], queryFn: () => unwrap(api.GET("/v1/me/badges")) as Promise<{ notifications?: number }> });
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <Screen refreshing={home.isRefetching} onRefresh={() => home.refetch()}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 12 }}>
        <View style={{ flex: 1 }}>
          <T v="small" tone="ink2">{me?.homeLat != null ? "Near you" : "United Kingdom"}</T>
          <T v="title" style={{ fontSize: 24, lineHeight: 30 }}>{greeting}{me?.name ? `, ${me.name.split(" ")[0]}` : ""}</T>
        </View>
        <View>
          <IconButton icon={Bell} label={`Notifications${badges.data?.notifications ? `, ${badges.data.notifications} new` : ""}`} onPress={() => router.push("/notifications")} />
          {!!badges.data?.notifications && <View style={{ position: "absolute", top: 8, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green }} />}
        </View>
      </View>

      <Pressable accessibilityRole="search" onPress={() => router.push({ pathname: "/(customer)/(tabs)/explore", params: { focus: "1" } })}
        style={{ height: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 }}>
        <Search size={20} color={colors.ink3} strokeWidth={1.75} />
        <T tone="ink3">Search food, services or businesses</T>
      </Pressable>

      <Async q={home} skeleton={<View style={{ gap: 16 }}><Skeleton h={34} /><Skeleton h={180} /><Skeleton h={72} /><Skeleton h={72} /></View>}>
        {(h) => (
          <>
            <Chips>
              <Chip label="All" on />
              {h.categories?.map((c) => <Chip key={c.key} label={c.label ?? ""} onPress={() => router.push({ pathname: c.kind === "food" ? "/(customer)/food" : "/(customer)/(tabs)/explore", params: { category: c.key! } })} />)}
            </Chips>

            {h.foodToday && h.foodToday.length > 0 && (
              <Section title="Today's drops near you" action={<LinkText label="See all" onPress={() => router.push("/(customer)/food")} />}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                  {h.foodToday.map((d) => <DropTile key={d.dropId} d={d} />)}
                </ScrollView>
              </Section>
            )}

            {h.bookAgain && h.bookAgain.length > 0 && (
              <Section title="Book again">
                <List>{h.bookAgain.map((b) => <BusinessRow key={b.id} b={b} />)}</List>
              </Section>
            )}

            <Section title="Book a service" action={<LinkText label="See all" onPress={() => router.push("/(customer)/(tabs)/explore")} />}>
              {h.nearYou && h.nearYou.length > 0 ? (
                <View>{h.nearYou.map((b, i) => <View key={b.id} style={i ? { borderTopWidth: 1, borderTopColor: colors.line } : undefined}><BusinessRow b={b} /></View>)}</View>
              ) : (
                <Empty title="No one near you yet" body="Plug is growing. Try searching a nearby town." />
              )}
            </Section>

            {h.topRated && h.topRated.length > 0 && (
              <Section title="Top rated">
                <View>{h.topRated.map((b, i) => <View key={b.id} style={i ? { borderTopWidth: 1, borderTopColor: colors.line } : undefined}><BusinessRow b={b} /></View>)}</View>
              </Section>
            )}
          </>
        )}
      </Async>
    </Screen>
  );
}
