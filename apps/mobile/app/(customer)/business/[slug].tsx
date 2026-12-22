import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BadgeCheck, ChevronLeft, Clock, Flag, Heart, MapPin, MessageCircle, Share2, Star } from "lucide-react-native";
import { duration, money, when } from "@plug/api-client";
import { Async, Avatar, Badge, BottomBar, Button, Chip, Chips, IconButton, List, Note, Photo, Row, Section, Skeleton, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { config } from "@/lib/config";
import { useBookingDraft } from "@/stores/booking";
import { useSession } from "@/stores/session";

type Tab = "services" | "reviews" | "about";

/** C10 Business profile: photos, rating, services, reviews, hours and policies. Book, message, save, share, report. */
export default function BusinessProfile() {
  const { slug, preview } = useLocalSearchParams<{ slug: string; preview?: string }>();
  const me = useSession((s) => s.me);
  const qc = useQueryClient();
  const draft = useBookingDraft();
  const [tab, setTab] = useState<Tab>("services");
  const near = me?.homeLat != null && me.homeLng != null ? { lat: me.homeLat, lng: me.homeLng } : undefined;
  const q = useQuery({
    queryKey: ["business", slug],
    queryFn: () => unwrap(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: slug }, query: near } })),
  });

  const fav = useMutation({
    mutationFn: async (on: boolean) => {
      const params = { path: { businessId: q.data!.id! } };
      if (on) await api.PUT("/v1/me/favourites/{businessId}", { params });
      else await api.DELETE("/v1/me/favourites/{businessId}", { params });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["business", slug] }),
  });
  const message = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/conversations", { body: { businessId: q.data!.id! } })),
    onSuccess: (c) => router.push({ pathname: "/chat/[id]", params: { id: c.id!, title: q.data?.name ?? "" } }),
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Async
        q={q}
        skeleton={
          <SafeAreaView style={{ gap: 16, padding: 20 }}>
            <Skeleton h={220} />
            <Skeleton h={24} w="60%" />
            <Skeleton h={60} />
          </SafeAreaView>
        }
      >
        {(p) => (
          <>
            <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
              <View>
                <Photo uri={p.coverUrl ?? p.photos?.[0]} height={260} />
                <SafeAreaView edges={["top"]} style={{ position: "absolute", left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
                  <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <IconButton icon={Share2} label="Share" onPress={() => void Share.share({ message: `${p.name} on Plug: ${config.webUrl}/${p.slug}` })} />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={p.favourite ? "Remove from saved" : "Save"}
                      onPress={() => fav.mutate(!p.favourite)}
                      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line }}
                    >
                      <Heart size={20} color={p.favourite ? colors.green : colors.ink} fill={p.favourite ? colors.green : "transparent"} strokeWidth={1.75} />
                    </Pressable>
                  </View>
                </SafeAreaView>
              </View>

              <View style={{ padding: 20, gap: 16 }}>
                <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
                  <Avatar name={p.name} src={p.logoUrl} size={64} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <T v="title">{p.name}</T>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {p.ratingCount ? (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }} accessibilityLabel={`Rated ${p.rating?.toFixed(1)} from ${p.ratingCount} reviews`}>
                          <Star size={14} color={colors.ink} fill={colors.ink} strokeWidth={1.75} />
                          <T v="small">{p.rating?.toFixed(1)} ({p.ratingCount})</T>
                        </View>
                      ) : (
                        <T v="small" tone="ink2">New on Plug</T>
                      )}
                      {p.verified && (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.tint, borderRadius: 6, paddingHorizontal: 8, height: 22 }}>
                          <BadgeCheck size={13} color={colors.greenDark} strokeWidth={1.75} />
                          <T v="caption" style={{ color: colors.greenDark }}>Verified</T>
                        </View>
                      )}
                    </View>
                  </View>
                </View>
                {p.tagline && <T tone="ink2">{p.tagline}</T>}
                <View style={{ gap: 6 }}>
                  {p.place && (
                    <Line icon={MapPin}>
                      {p.place.mobile ? `Comes to you around ${p.place.area ?? p.place.city ?? ""}` : [p.place.area, p.place.city].filter(Boolean).join(", ")}
                      {p.place.distanceLabel ? ` · ${p.place.distanceLabel}` : ""}
                    </Line>
                  )}
                  {p.availability && <Line icon={Clock} green>{p.availability}</Line>}
                  {p.replyMinutes ? <Line icon={MessageCircle}>Usually replies in {p.replyMinutes < 60 ? `${p.replyMinutes} mins` : `${Math.round(p.replyMinutes / 60)} hrs`}</Line> : null}
                </View>

                {p.photos && p.photos.length > 1 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {p.photos.map((u) => <Photo key={u} uri={u} height={110} radius={12} style={{ width: 110 }} />)}
                  </ScrollView>
                )}

                <Chips>
                  <Chip label="Services" on={tab === "services"} onPress={() => setTab("services")} />
                  <Chip label={`Reviews${p.ratingCount ? ` (${p.ratingCount})` : ""}`} on={tab === "reviews"} onPress={() => setTab("reviews")} />
                  <Chip label="About" on={tab === "about"} onPress={() => setTab("about")} />
                </Chips>

                {tab === "services" && (
                  <View style={{ gap: 16 }}>
                    {!p.services?.length && <T tone="ink2">No services listed yet.</T>}
                    {p.services?.map((g) => (
                      <Section key={g.name ?? "services"} title={g.name ?? "Services"}>
                        <List>
                          {g.services?.map((s) => (
                            <Row
                              key={s.id}
                              testID="service-row"
                              title={s.name}
                              sub={`${duration(s.durationMin ?? 0)}${s.deposit ? ` · ${money(s.deposit, s.currency)} deposit` : ""}`}
                              right={<T v="heading">{s.priceFrom ? "from " : ""}{money(s.price ?? 0, s.currency)}</T>}
                              onPress={preview ? undefined : () => {
                                draft.reset();
                                draft.set({ businessId: p.id, businessName: p.name, businessSlug: p.slug, serviceId: s.id, serviceName: s.name, durationMin: s.durationMin, price: s.price, currency: s.currency, photo: s.photo ?? p.coverUrl });
                                router.push({ pathname: "/(customer)/book/service", params: { slug: p.slug! } });
                              }}
                            />
                          ))}
                        </List>
                      </Section>
                    ))}
                    {p.packages && p.packages.length > 0 && (
                      <Section title="Packages">
                        <List>
                          {p.packages.map((k) => (
                            <Row
                              key={k.id}
                              title={k.name}
                              sub={`${k.sessions} sessions · ${money(k.perSession ?? 0, k.currency)} each`}
                              right={<T v="heading">{money(k.price ?? 0, k.currency)}</T>}
                              onPress={() => router.push({ pathname: "/(customer)/packages", params: { slug: p.slug! } })}
                            />
                          ))}
                        </List>
                      </Section>
                    )}
                  </View>
                )}

                {tab === "reviews" && (
                  <View style={{ gap: 10 }}>
                    {!p.reviews?.reviews?.length && <T tone="ink2">No reviews yet.</T>}
                    {p.reviews?.reviews?.map((r) => (
                      <View key={r.id} style={{ backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 8 }}>
                        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                          <Avatar name={r.author} size={32} />
                          <T v="small" style={{ flex: 1 }}>{r.author}</T>
                          <View style={{ flexDirection: "row", gap: 2 }} accessibilityLabel={`${r.rating} out of 5`}>
                            {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={12} color={n <= (r.rating ?? 0) ? colors.ink : colors.line} fill={n <= (r.rating ?? 0) ? colors.ink : "transparent"} strokeWidth={1.75} />)}
                          </View>
                        </View>
                        {r.about && <T v="caption" tone="ink3">{r.about}</T>}
                        {r.body && <T>{r.body}</T>}
                        {r.reply && <T v="small" tone="ink2" style={{ borderLeftWidth: 2, borderLeftColor: colors.line, paddingLeft: 10 }}>{p.name}: {r.reply}</T>}
                      </View>
                    ))}
                  </View>
                )}

                {tab === "about" && (
                  <View style={{ gap: 16 }}>
                    {p.bio && <T>{p.bio}</T>}
                    {p.team && p.team.length > 0 && <T v="small" tone="ink2">Team: {p.team.join(", ")}</T>}
                    {p.hours && p.hours.length > 0 && (
                      <Section title="Opening hours">
                        <List>{p.hours.map((h) => <Row key={h.day} title={h.day} right={h.periods?.length ? h.periods.join(", ") : "Closed"} />)}</List>
                      </Section>
                    )}
                    {p.policies && (
                      <Note>
                        {p.policies.freeCancelHours ? `Free cancellation until ${p.policies.freeCancelHours} hours before.` : "Deposits are non-refundable."}
                        {p.policies.noShowKeepsDeposit ? " Missed appointments keep the deposit." : ""}
                        {p.policies.cashAccepted ? " Cash accepted." : ""}
                      </Note>
                    )}
                    {p.instagram && <Badge label={`@${p.instagram}`} kind="cream" />}
                    <Button title="Report this business" kind="secondary" small icon={Flag} onPress={() => router.push({ pathname: "/(customer)/report", params: { targetType: "business", targetId: p.id! } })} />
                  </View>
                )}
              </View>
            </ScrollView>
            {preview ? (
              <BottomBar>
                <T v="small" tone="ink2" center accessibilityRole="alert">Preview. This is what clients see. Booking and messages are off here.</T>
              </BottomBar>
            ) : <BottomBar>
              <View style={{ flexDirection: "row", gap: 12 }}>
                <Button title="Message" kind="secondary" style={{ flex: 1 }} onPress={() => message.mutate()} loading={message.isPending} />
                <Button testID="book-cta" title="Book" style={{ flex: 2 }} onPress={() => setTab("services")} disabled={!p.services?.length} />
              </View>
              {p.nextAvailable && <T v="caption" tone="ink3" center>Next free: {when(p.nextAvailable)}</T>}
            </BottomBar>}
          </>
        )}
      </Async>
    </View>
  );
}

function Line({ icon: I, children, green }: { icon: typeof MapPin; children: React.ReactNode; green?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
      <I size={16} color={colors.ink2} strokeWidth={1.75} />
      <T v="small" tone={green ? "green" : "ink2"} style={{ flex: 1 }}>{children}</T>
    </View>
  );
}
