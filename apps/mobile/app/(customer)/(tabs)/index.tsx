import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { Bell, Search } from "lucide-react-native";
import { Async, Chip, Chips, Empty, IconButton, LinkText, List, Screen, Section, Skeleton, T, colors } from "@/components/ui";
import { BusinessRow, BusinessTile, DropTile } from "@/components/cards";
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
      <View style={{ flexDirection: "row", alignItems: "flex-start", paddingTop: 14 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <T v="small" tone="ink2">{me?.homeLat != null ? "Near you" : "United Kingdom"}</T>
          <T v="display">{greeting}{me?.name ? `,\n${me.name.split(" ")[0]}` : ""}</T>
        </View>
        <View>
          <IconButton icon={Bell} label={`Notifications${badges.data?.notifications ? `, ${badges.data.notifications} new` : ""}`} onPress={() => router.push("/notifications")} />
          {!!badges.data?.notifications && <View style={{ position: "absolute", top: 7, right: 9, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.ink, borderWidth: 2, borderColor: colors.white }} />}
        </View>
      </View>

      <Pressable accessibilityRole="search" onPress={() => router.push({ pathname: "/(customer)/(tabs)/explore", params: { focus: "1" } })}
        style={({ pressed }) => ({ height: 50, borderRadius: 25, backgroundColor: pressed ? colors.surface2 : colors.surface, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18 })}>
        <Search size={19} color={colors.ink} strokeWidth={1.8} />
        <T tone="ink2">Braids, barbers, jollof, cakes</T>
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
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 20 }} style={{ marginRight: -20 }}>
                  {h.foodToday.map((d) => <DropTile key={d.dropId} d={d} width={220} />)}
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
                <Empty title="No one near you yet" body="Kerbstall is growing. Try searching a nearby town." />
              )}
            </Section>

            {h.topRated && h.topRated.length > 0 && (
              <Section title="Top rated">
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 20 }} style={{ marginRight: -20 }}>
                  {h.topRated.map((b) => <BusinessTile key={b.id} b={b} width={168} />)}
                </ScrollView>
              </Section>
            )}
          </>
        )}
      </Async>
    </Screen>
  );
}
