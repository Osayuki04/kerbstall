import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BadgeCheck, ChevronLeft, Clock, Flag, Heart, MapPin, MessageCircle, Share2, Star } from "lucide-react-native";
import { duration, money, when } from "@plug/api-client";
import { Async, Avatar, Badge, BottomBar, Button, IconButton, List, Note, Photo, Row, Section, Segmented, Skeleton, T, colors } from "@/components/ui";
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
                <Photo uri={p.coverUrl ?? p.photos?.[0]} height={340} />
                <SafeAreaView edges={["top"]} style={{ position: "absolute", left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
                  <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <IconButton icon={Share2} label="Share" onPress={() => void Share.share({ message: `${p.name} on Kerbstall: ${config.webUrl}/${p.slug}` })} />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={p.favourite ? "Remove from saved" : "Save"}
                      onPress={() => fav.mutate(!p.favourite)}
                      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.white, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
                    >
                      <Heart size={19} color={colors.ink} fill={p.favourite ? colors.ink : "transparent"} strokeWidth={1.6} />
                    </Pressable>
                  </View>
                </SafeAreaView>
              </View>

              <View style={{ padding: 20, paddingTop: 22, gap: 18 }}>
                <View style={{ gap: 12 }}>
                  <View style={{ flexDirection: "row", gap: 14, alignItems: "flex-start" }}>
                    <T v="hero" style={{ flex: 1 }}>{p.name}</T>
                    {p.logoUrl ? <Avatar name={p.name} src={p.logoUrl} size={52} /> : null}
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    {p.ratingCount ? (
                      <Pill label={`${p.rating?.toFixed(1)}  ·  ${p.ratingCount} reviews`} icon={<Star size={12} color={colors.ink} fill={colors.ink} strokeWidth={0} />} a11y={`Rated ${p.rating?.toFixed(1)} from ${p.ratingCount} reviews`} />
                    ) : (
                      <Pill label="New on Kerbstall" />
                    )}
                    {p.verified && <Pill label="Verified" icon={<BadgeCheck size={13} color={colors.ink} strokeWidth={1.8} />} />}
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
                    {p.photos.map((u) => <Photo key={u} uri={u} height={150} radius={10} style={{ width: 120 }} />)}
                  </ScrollView>
                )}

                <Segmented<Tab>
                  value={tab}
                  onChange={setTab}
                  options={[{ key: "services", label: "Services" }, { key: "reviews", label: `Reviews${p.ratingCount ? ` ${p.ratingCount}` : ""}` }, { key: "about", label: "About" }]}
                />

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
                              right={<T v="heading" num>{s.priceFrom ? "from " : ""}{money(s.price ?? 0, s.currency)}</T>}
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
                              right={<T v="heading" num>{money(k.price ?? 0, k.currency)}</T>}
                              onPress={() => router.push({ pathname: "/(customer)/packages", params: { slug: p.slug! } })}
                            />
                          ))}
                        </List>
                      </Section>
                    )}
                  </View>
                )}

                {tab === "reviews" && (
                  <View>
                    {!p.reviews?.reviews?.length && <T tone="ink2">No reviews yet.</T>}
                    {p.reviews?.reviews?.map((r, i) => (
                      <View key={r.id} style={{ paddingVertical: 16, gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                          <Avatar name={r.author} size={32} />
                          <T v="smallStrong" style={{ flex: 1 }}>{r.author}</T>
                          <View style={{ flexDirection: "row", gap: 2 }} accessibilityLabel={`${r.rating} out of 5`}>
                            {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={12} color={n <= (r.rating ?? 0) ? colors.ink : colors.lineStrong} fill={n <= (r.rating ?? 0) ? colors.ink : "transparent"} strokeWidth={n <= (r.rating ?? 0) ? 0 : 1.4} />)}
                          </View>
                        </View>
                        {r.about && <T v="caption" tone="ink3">{r.about}</T>}
                        {r.body && <T>{r.body}</T>}
                        {r.reply && (
                          <View style={{ backgroundColor: colors.surface, borderRadius: 10, padding: 12, gap: 2 }}>
                            <T v="smallStrong">{p.name}</T>
                            <T v="small" tone="ink2">{r.reply}</T>
                          </View>
                        )}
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
                    {p.instagram && <Badge label={`@${p.instagram}`} kind="neutral" />}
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
              <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <T v="caption" tone="ink2">{p.nextAvailable ? "Next free" : "Book online"}</T>
                  <T v="bodyStrong" num lines={1}>{p.nextAvailable ? when(p.nextAvailable) : "Pick a service"}</T>
                </View>
                <IconButton icon={MessageCircle} label="Message" onPress={() => message.mutate()} size={50} />
                <Button testID="book-cta" title="Book" style={{ paddingHorizontal: 30 }} onPress={() => setTab("services")} disabled={!p.services?.length} />
              </View>
            </BottomBar>}
          </>
        )}
      </Async>
    </View>
  );
}

function Line({ icon: I, children, green }: { icon: typeof MapPin; children: React.ReactNode; green?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
      <I size={16} color={colors.ink} strokeWidth={1.6} />
      <T v={green ? "smallStrong" : "small"} tone={green ? "ink" : "ink2"} style={{ flex: 1 }}>{children}</T>
    </View>
  );
}

function Pill({ label, icon, a11y }: { label: string; icon?: React.ReactNode; a11y?: string }) {
  return (
    <View accessibilityLabel={a11y ?? label} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 28, paddingHorizontal: 11, borderRadius: 14, borderWidth: 1, borderColor: colors.line }}>
      {icon}
      <T v="caption" num>{label}</T>
    </View>
  );
}
