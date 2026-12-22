import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { Star } from "lucide-react-native";
import { Meter, errorText } from "@/components/biz";
import { Avatar, Button, Card, Empty, ErrorView, Field, Header, ListSkeleton, Photo, Screen, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Review = Schemas["ReviewServiceReviewView"];

const ago = (iso?: string) => {
  if (!iso) return "";
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : d < 7 ? `${d} days ago` : d < 60 ? `${Math.floor(d / 7)} weeks ago` : new Date(iso).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
};

/** B21 Reviews: average and spread, every review, and a public reply to each. */
export default function Reviews() {
  const { id, p } = useBiz();
  const q = useInfiniteQuery({
    queryKey: ["biz-reviews", id],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => unwrap(api.GET("/v1/business/{businessId}/reviews", { params: { ...p(), query: { cursor: pageParam, limit: 20 } } })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const summary = q.data?.pages[0]?.summary;
  const reviews = q.data?.pages.flatMap((pg) => pg.reviews ?? []) ?? [];
  const stars = (summary?.stars ?? {}) as Record<string, number>;
  const total = summary?.count ?? 0;

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Header title="Reviews" />
      {q.isLoading ? <ListSkeleton /> : q.isError ? <ErrorView retry={() => void q.refetch()} /> : (
        <>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
              <View style={{ alignItems: "center", width: 80 }}>
                <T v="display">{(summary?.average ?? 0).toFixed(1)}</T>
                <T v="caption" tone="ink2">{total} reviews</T>
              </View>
              <View style={{ flex: 1, gap: 5 }}>
                {[5, 4, 3, 2, 1].map((n) => (
                  <View key={n} style={{ flexDirection: "row", alignItems: "center", gap: 8 }} accessible accessibilityLabel={`${n} stars: ${stars[n] ?? 0}`}>
                    <T v="caption" tone="ink2" style={{ width: 10 }}>{n}</T>
                    <View style={{ flex: 1 }}><Meter value={total ? ((stars[n] ?? 0) / total) * 100 : 0} /></View>
                  </View>
                ))}
              </View>
            </View>
          </Card>
          {reviews.length === 0 ? <Empty icon={Star} title="No reviews yet" body="Clients are asked for a review a few hours after their visit." /> : reviews.map((r) => <ReviewCard key={r.id} r={r} />)}
          {q.hasNextPage && <Button kind="secondary" small title="Show more" loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />}
        </>
      )}
    </Screen>
  );
}

function ReviewCard({ r }: { r: Review }) {
  const qc = useQueryClient();
  const { id, p } = useBiz();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(r.reply ?? "");
  const reply = useMutation({
    mutationFn: () => unwrap(api.PUT("/v1/business/{businessId}/reviews/{reviewId}/reply", { params: p({ reviewId: r.id! }), body: { reply: text.trim() } })),
    onSuccess: () => { setOpen(false); void qc.invalidateQueries({ queryKey: ["biz-reviews", id] }); },
  });
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Avatar name={r.author} size={36} />
        <View style={{ flex: 1 }}>
          <T v="bodyStrong">{r.author}</T>
          <T v="caption" tone="ink2">{[r.about, ago(r.createdAt)].filter(Boolean).join(" · ")}</T>
        </View>
        <View style={{ flexDirection: "row", gap: 1 }} accessible accessibilityLabel={`${r.rating} out of 5`}>
          {Array.from({ length: 5 }, (_, i) => <Star key={i} size={12} color={colors.ink} fill={i < (r.rating ?? 0) ? colors.ink : "transparent"} strokeWidth={1.5} />)}
        </View>
      </View>
      {r.body && <T>{r.body}</T>}
      {(r.photos?.length ?? 0) > 0 && <View style={{ flexDirection: "row", gap: 8 }}>{r.photos!.slice(0, 3).map((u) => <Photo key={u} uri={u} height={72} radius={10} style={{ width: 72 }} />)}</View>}
      {r.reply && !open && (
        <View style={{ backgroundColor: colors.bg, borderRadius: 10, padding: 12, gap: 2 }}>
          <T v="caption" tone="ink2">Your reply</T>
          <T v="small">{r.reply}</T>
        </View>
      )}
      {open ? (
        <View style={{ gap: 8 }}>
          <Field accessibilityLabel="Your reply" value={text} onChangeText={setText} multiline maxLength={600} autoFocus placeholder="Thank them, or answer what they raised. Everyone can see this." />
          {reply.isError && <T v="small" tone="danger">{errorText(reply.error)}</T>}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button kind="secondary" title="Cancel" style={{ flex: 1 }} onPress={() => setOpen(false)} />
            <Button title="Post reply" style={{ flex: 1 }} disabled={!text.trim()} loading={reply.isPending} onPress={() => reply.mutate()} />
          </View>
        </View>
      ) : <Button kind="secondary" small title={r.reply ? "Edit reply" : "Reply"} onPress={() => setOpen(true)} />}
    </Card>
  );
}
