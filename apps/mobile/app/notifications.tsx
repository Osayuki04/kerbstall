import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { FlatList, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bell, CalendarCheck, MessageCircle, ShoppingBag, Star } from "lucide-react-native";
import { when } from "@plug/api-client";
import { Empty, ErrorView, Header, ListSkeleton, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { openRef } from "@/lib/links";

type Item = Schemas["NotificationFeedItem"];

const iconFor = (kind?: string) =>
  kind?.startsWith("order") ? ShoppingBag : kind?.includes("review") ? Star : kind?.includes("message") ? MessageCircle : kind?.startsWith("booking") || kind?.startsWith("appointment") ? CalendarCheck : Bell;

/** C19 Notifications: everything we sent, newest first. Tapping one opens what it is about and marks it read. */
export default function Notifications() {
  const qc = useQueryClient();
  const q = useInfiniteQuery({
    queryKey: ["notifications"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => unwrap(api.GET("/v1/notifications", { params: { query: { before: pageParam, limit: 30 } } })),
    getNextPageParam: (p) => p.nextBefore ?? undefined,
  });
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.items ?? []) ?? [], [q.data]);
  const unread = q.data?.pages[0]?.unread ?? 0;
  const read = useMutation({
    mutationFn: (ids?: string[]) => unwrap(api.POST("/v1/notifications/read", { body: { ids } })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["notifications"] }); void qc.invalidateQueries({ queryKey: ["badges"] }); },
  });

  const open = (n: Item) => {
    if (!n.read) read.mutate([n.id!]);
    const data = (n.data ?? {}) as Record<string, unknown>;
    openRef(data.type, data.id);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={{ paddingHorizontal: 20 }}>
        <Header
          title="Notifications"
          right={unread > 0 ? <Pressable accessibilityRole="button" onPress={() => read.mutate(undefined)} hitSlop={8}><T v="small" tone="accent">Mark all read</T></Pressable> : undefined}
        />
      </View>
      {q.isLoading ? (
        <View style={{ padding: 20 }}><ListSkeleton rows={6} /></View>
      ) : q.isError ? (
        <ErrorView retry={() => q.refetch()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id!}
          refreshing={q.isRefetching}
          onRefresh={() => q.refetch()}
          onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32, gap: 8, flexGrow: 1 }}
          ListEmptyComponent={<Empty icon={Bell} title="Nothing yet" body="Booking updates, order alerts and replies show up here." />}
          renderItem={({ item: n }) => {
            const I = iconFor(n.kind);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${n.read ? "" : "New. "}${n.title}. ${n.body ?? ""}`}
                onPress={() => open(n)}
                style={{ flexDirection: "row", gap: 12, padding: 14, borderRadius: 14, backgroundColor: n.read ? colors.white : colors.surface, borderWidth: 1, borderColor: n.read ? colors.line : colors.surface }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: n.read ? colors.bg : colors.white, alignItems: "center", justifyContent: "center" }}>
                  <I size={20} color={colors.accent} strokeWidth={1.75} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T v="bodyStrong">{n.title}</T>
                  {n.body && <T v="small" tone="ink2" lines={3}>{n.body}</T>}
                  <T v="caption" tone="ink3">{when(n.createdAt)}</T>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}
