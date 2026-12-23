import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft, Heart, Search, SlidersHorizontal, Star, UtensilsCrossed } from "lucide-react-native";
import { Chip, Empty, ErrorView, IconButton, ListSkeleton, Photo, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useSession } from "@/stores/session";

type Card = Schemas["SearchServiceDropCard"];
type Day = "today" | "tomorrow";
type Way = "collection" | "delivery";

/** C25 Food near you: drops from home cooks and bakers that are taking orders, soonest cutoff first. */
export default function Food() {
  const me = useSession((s) => s.me);
  const qc = useQueryClient();
  const [day, setDay] = useState<Day | undefined>("today");
  const [way, setWay] = useState<Way | undefined>();
  const near = me?.homeLat != null ? { lat: me.homeLat, lng: me.homeLng } : {};
  const key = ["food", day, way, near];
  const q = useQuery({
    queryKey: key,
    queryFn: () => unwrap(api.GET("/v1/public/food", { params: { query: { ...near, country: me?.country, day, fulfilment: way } } })),
  });
  const fav = useMutation({
    mutationFn: async (c: Card) => {
      const params = { path: { businessId: c.businessId! } };
      if (c.favourite) await api.DELETE("/v1/me/favourites/{businessId}", { params });
      else await api.PUT("/v1/me/favourites/{businessId}", { params });
    },
    onMutate: (c) => qc.setQueryData<Card[]>(key, (old) => old?.map((x) => (x.businessId === c.businessId ? { ...x, favourite: !c.favourite } : x))),
    onSettled: () => qc.invalidateQueries({ queryKey: ["food"] }),
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingTop: 8, alignItems: "center" }}>
        <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />
        <Pressable
          accessibilityRole="search"
          accessibilityLabel="Search food"
          onPress={() => router.push({ pathname: "/(customer)/(tabs)/explore", params: { type: "food", focus: "1" } })}
          style={{ flex: 1, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14 }}
        >
          <Search size={18} color={colors.ink2} strokeWidth={1.75} />
          <T tone="ink">Food</T>
        </Pressable>
        <IconButton icon={SlidersHorizontal} label="Filters" onPress={() => router.push({ pathname: "/(customer)/(tabs)/explore", params: { type: "food", filters: "1" } })} />
      </View>
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingVertical: 14 }}>
        <Chip label="Today" on={day === "today"} onPress={() => setDay(day === "today" ? undefined : "today")} />
        <Chip label="Tomorrow" on={day === "tomorrow"} onPress={() => setDay(day === "tomorrow" ? undefined : "tomorrow")} />
        <Chip label="Collection" on={way === "collection"} onPress={() => setWay(way === "collection" ? undefined : "collection")} />
        <Chip label="Delivery" on={way === "delivery"} onPress={() => setWay(way === "delivery" ? undefined : "delivery")} />
      </View>
      {q.isLoading ? (
        <View style={{ paddingHorizontal: 20 }}><ListSkeleton rows={3} /></View>
      ) : q.isError ? (
        <ErrorView retry={() => q.refetch()} />
      ) : (
        <FlatList
          data={q.data ?? []}
          keyExtractor={(c) => c.dropId!}
          refreshing={q.isRefetching}
          onRefresh={() => q.refetch()}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32, gap: 20, flexGrow: 1 }}
          ListEmptyComponent={
            <Empty
              icon={UtensilsCrossed}
              title={day === "today" ? "No food drops left today" : "No food drops match"}
              body={day ? "Try another day, or follow cooks to hear when they post a menu." : "Follow cooks and bakers to hear when they post a menu."}
            />
          }
          renderItem={({ item: c }) => (
            <Pressable
              testID="food-card"
              accessibilityRole="button"
              accessibilityLabel={`${c.businessName}. ${c.title}. ${c.label}`}
              onPress={() => router.push({ pathname: "/(customer)/shop/[slug]", params: { slug: c.businessSlug!, drop: c.dropId! } })}
              style={{ gap: 8 }}
            >
              <View>
                <Photo uri={c.coverUrl} height={170} radius={16} />
                {c.platesLeft != null && c.platesLeft > 0 && (
                  <View style={{ position: "absolute", left: 12, top: 12, backgroundColor: colors.white, borderRadius: 999, paddingHorizontal: 10, height: 26, justifyContent: "center" }}>
                    <T v="caption">{c.platesLeft} left</T>
                  </View>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={c.favourite ? `Remove ${c.businessName} from saved` : `Save ${c.businessName}`}
                  onPress={() => (me ? fav.mutate(c) : router.push("/(auth)/welcome"))}
                  hitSlop={8}
                  style={{ position: "absolute", right: 12, top: 12, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" }}
                >
                  <Heart size={18} color={c.favourite ? colors.accent : colors.ink} fill={c.favourite ? colors.accent : "transparent"} strokeWidth={1.75} />
                </Pressable>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <T v="heading" style={{ flex: 1 }}>{c.businessName}</T>
                {c.ratingCount ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Star size={13} color={colors.ink} fill={colors.ink} strokeWidth={1.75} />
                    <T v="small">{c.rating?.toFixed(1)}</T>
                    <T v="small" tone="ink3">({c.ratingCount})</T>
                  </View>
                ) : null}
              </View>
              <T v="small" tone="ink2">{[c.tagline, c.distanceLabel].filter(Boolean).join(" · ")}</T>
              <T v="small" tone="accent">{c.label}{c.delivery ? " · delivery available" : ""}</T>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}
