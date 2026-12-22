import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Search } from "lucide-react-native";
import { Button, Chip, Chips, Empty, ErrorView, Field, ListSkeleton, T, colors } from "@/components/ui";
import { BusinessRow } from "@/components/cards";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/stores/session";

const SORTS = [
  { key: "recommended", label: "Recommended" },
  { key: "distance", label: "Nearest" },
  { key: "rating", label: "Top rated" },
  { key: "price", label: "Price" },
];

/** C09 Explore / search results with filters. */
export default function Explore() {
  const params = useLocalSearchParams<{ category?: string; focus?: string; type?: string }>();
  const me = useSession((s) => s.me);
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [category, setCategory] = useState<string | undefined>(params.category);
  const [sort, setSort] = useState("recommended");
  const [today, setToday] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [type, setType] = useState<string | undefined>(params.type);
  useEffect(() => setCategory(params.category), [params.category]);
  useEffect(() => setType(params.type), [params.type]);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const cats = useQuery({ queryKey: ["categories"], queryFn: () => unwrap(api.GET("/v1/public/categories")) });
  const where = me?.homeLat != null ? { lat: me.homeLat, lng: me.homeLng } : {};
  const results = useInfiniteQuery({
    queryKey: ["search", debounced, category, type, sort, today, mobile, where],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET("/v1/public/search", { params: { query: { q: debounced || undefined, category, type, sort, today: today || undefined, mobile: mobile || undefined, ...where, country: me?.country ?? "GB", cursor: pageParam, limit: 20 } } })),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = results.data?.pages.flatMap((p) => p.results ?? []) ?? [];
  const summary = results.data?.pages[0]?.summary;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 12 }}>
        <T v="title" style={{ fontSize: 26, lineHeight: 32 }}>Explore</T>
        <View>
          <Field testID="search" value={q} onChangeText={setQ} placeholder="Braids, barbers, jollof, cakes" autoFocus={params.focus === "1"} returnKeyType="search" style={{ paddingLeft: 44 }} />
          <View style={{ position: "absolute", left: 16, top: 15 }} pointerEvents="none"><Search size={20} color={colors.ink3} strokeWidth={1.75} /></View>
        </View>
        <Chips>
          <Chip label="All" on={!category} onPress={() => setCategory(undefined)} />
          {cats.data?.map((c) => <Chip key={c.key} label={c.label ?? ""} on={category === c.key} onPress={() => setCategory(category === c.key ? undefined : c.key)} />)}
        </Chips>
        <Chips>
          {type && <Chip label={type === "food" ? "Food only" : type === "products" ? "Shops only" : "Services only"} on onPress={() => setType(undefined)} />}
          <Chip label="Available today" on={today} onPress={() => setToday(!today)} />
          <Chip label="Comes to you" on={mobile} onPress={() => setMobile(!mobile)} />
          {SORTS.map((s) => <Chip key={s.key} label={s.label} on={sort === s.key} onPress={() => setSort(s.key)} />)}
        </Chips>
        {summary && <T v="small" tone="ink2" style={{ paddingBottom: 4 }}>{summary}</T>}
      </View>
      {results.isLoading ? (
        <View style={{ paddingHorizontal: 20 }}><ListSkeleton rows={6} /></View>
      ) : results.isError ? (
        <ErrorView retry={() => results.refetch()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(b) => b.id!}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.line }} />}
          renderItem={({ item }) => <BusinessRow b={item} />}
          ListEmptyComponent={<Empty icon={Search} title="Nobody matches that yet" body="Try another word, or turn off a filter." />}
          onEndReached={() => results.hasNextPage && results.fetchNextPage()}
          onEndReachedThreshold={0.4}
          ListFooterComponent={results.isFetchingNextPage ? <ListSkeleton rows={2} /> : results.hasNextPage ? <Button title="Show more" kind="secondary" small onPress={() => results.fetchNextPage()} style={{ alignSelf: "center", marginTop: 12 }} /> : undefined}
          refreshing={results.isRefetching}
          onRefresh={() => results.refetch()}
        />
      )}
    </SafeAreaView>
  );
}
