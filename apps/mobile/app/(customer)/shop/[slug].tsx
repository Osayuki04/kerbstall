import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, Pressable, ScrollView, Share, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft, Clock, Heart, Plus, Share2, Star, Store } from "lucide-react-native";
import { money } from "@plug/api-client";
import { Async, BottomBar, Button, Chip, Chips, Empty, IconButton, Photo, Skeleton, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { config } from "@/lib/config";
import { pickDrop, shopItems, type ShopItem } from "@/lib/shop";
import { basketCount, basketSubtotal, useBasket } from "@/stores/basket";
import { useSession } from "@/stores/session";

/** C26 Seller shop: a cook's menu for a drop, or a shop's products. Simple items go straight in the basket. */
export default function Shop() {
  const { slug, drop: dropParam } = useLocalSearchParams<{ slug: string; drop?: string }>();
  const me = useSession((s) => s.me);
  const qc = useQueryClient();
  const basket = useBasket();
  const near = me?.homeLat != null && me.homeLng != null ? { lat: me.homeLat, lng: me.homeLng } : undefined;
  const q = useQuery({ queryKey: ["business", slug], queryFn: () => unwrap(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: slug }, query: near } })) });
  const p = q.data;
  const drop = pickDrop(p, dropParam);
  const items = shopItems(p, drop);
  const closed = drop ? !drop.takingOrders : false;

  const toggle = useMutation({
    mutationFn: async (what: "favourite" | "following") => {
      const params = { path: { businessId: p!.id! } };
      const on = what === "favourite" ? p!.favourite : p!.following;
      if (what === "favourite") await (on ? api.DELETE("/v1/me/favourites/{businessId}", { params }) : api.PUT("/v1/me/favourites/{businessId}", { params }));
      else await (on ? api.DELETE("/v1/me/following/{businessId}", { params }) : api.PUT("/v1/me/following/{businessId}", { params }));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["business", slug] }),
  });
  const needAccount = (fn: () => void) => (me ? fn() : router.push("/(auth)/welcome"));

  const quickAdd = (it: ShopItem) => {
    if (it.variants.length || it.addons.length) {
      router.push({ pathname: "/(customer)/item", params: { slug, productId: it.productId, drop: drop?.id ?? "" } });
      return;
    }
    const doAdd = () => basket.add(
      { businessId: p!.id!, businessName: p!.name ?? "", businessSlug: p!.slug!, currency: p!.currency ?? "GBP", dropId: drop?.id },
      { productId: it.productId, addonIds: [], name: it.name, unitPrice: it.price, photo: it.photo, max: it.left },
    );
    if (basket.wouldReplace(p!.id!, drop?.id)) {
      Alert.alert("Start a new basket?", `Your basket has items from ${basket.businessName}. Adding this empties it.`, [
        { text: "Keep it", style: "cancel" },
        { text: "Start new", style: "destructive", onPress: doAdd },
      ]);
    } else doAdd();
  };

  const mine = basket.businessId === p?.id && basket.dropId === (drop?.id ?? null);
  const count = mine ? basketCount(basket.lines) : 0;
  const inBasket = (id: string) => (mine ? basket.lines.filter((l) => l.productId === id).reduce((n, l) => n + l.qty, 0) : 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Async q={q} skeleton={<SafeAreaView style={{ padding: 20, gap: 16 }}><Skeleton h={200} /><Skeleton h={24} w="60%" /><Skeleton h={80} /><Skeleton h={80} /></SafeAreaView>}>
        {(p) => (
          <>
            <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
              <View>
                <Photo uri={drop?.coverUrl ?? p.coverUrl ?? p.photos?.[0]} height={230} />
                <SafeAreaView edges={["top"]} style={{ position: "absolute", left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
                  <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <IconButton icon={Share2} label="Share" onPress={() => void Share.share({ message: `${p.name} on Kerbstall: ${config.webUrl}/${p.slug}${drop ? `/drops/${drop.id}` : "/shop"}` })} />
                    <Pressable accessibilityRole="button" accessibilityLabel={p.favourite ? "Remove from saved" : "Save"} onPress={() => needAccount(() => toggle.mutate("favourite"))}
                      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line }}>
                      <Heart size={20} color={p.favourite ? colors.accent : colors.ink} fill={p.favourite ? colors.accent : "transparent"} strokeWidth={1.75} />
                    </Pressable>
                  </View>
                </SafeAreaView>
              </View>
              <View style={{ padding: 20, gap: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <T v="title" style={{ flex: 1 }}>{p.name}</T>
                  <Pressable accessibilityRole="button" onPress={() => needAccount(() => toggle.mutate("following"))} hitSlop={8}>
                    <T v="bodyStrong" tone="accent">{p.following ? "Following" : "Follow"}</T>
                  </Pressable>
                </View>
                <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  {p.ratingCount ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <Star size={13} color={colors.ink} fill={colors.ink} strokeWidth={1.75} />
                      <T v="small">{p.rating?.toFixed(1)}</T>
                      <T v="small" tone="ink3">({p.ratingCount})</T>
                    </View>
                  ) : <T v="small" tone="ink2">New on Kerbstall</T>}
                  {p.hygieneRating != null && <Pill label={`Hygiene rated ${p.hygieneRating}`} />}
                  {p.verified && <Pill label="Verified" />}
                </View>
                <T v="small" tone="ink2">{[p.tagline, p.place?.area ?? p.place?.city, p.place?.distanceLabel].filter(Boolean).join(" · ")}</T>

                {p.drops && p.drops.length > 1 && (
                  <Chips>
                    {p.drops.map((d) => <Chip key={d.id} label={d.title ?? ""} on={d.id === drop?.id} onPress={() => router.setParams({ drop: d.id })} />)}
                  </Chips>
                )}
                {drop && (
                  <View style={{ flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: closed ? colors.surface : colors.surface, borderRadius: 12, padding: 12 }}>
                    <Clock size={18} color={closed ? colors.ink2 : colors.ink} strokeWidth={1.75} />
                    <T v="small" style={{ flex: 1, color: closed ? colors.ink2 : colors.ink }}>
                      {closed ? `${drop.title}: orders have closed` : `${drop.title} · ${dropWindow(drop)}`}
                    </T>
                  </View>
                )}

                {items.length === 0 ? (
                  <Empty icon={Store} title={p.type === "food" ? "No menu up right now" : "Nothing for sale right now"} body={p.following ? "You'll hear when they post the next one." : "Follow to hear when they post the next one."} />
                ) : (
                  <View>
                    {items.map((it, i) => {
                      const n = inBasket(it.productId);
                      const out = it.soldOut || closed;
                      return (
                        <Pressable
                          key={it.productId}
                          testID="menu-item"
                          accessibilityRole="button"
                          accessibilityLabel={`${it.name}, ${money(it.price, p.currency)}${it.soldOut ? ", sold out" : it.left != null ? `, ${it.left} left` : ""}`}
                          disabled={it.soldOut}
                          onPress={() => router.push({ pathname: "/(customer)/item", params: { slug, productId: it.productId, drop: drop?.id ?? "" } })}
                          style={{ flexDirection: "row", gap: 12, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line, opacity: it.soldOut ? 0.5 : 1 }}
                        >
                          <Photo uri={it.photo} height={76} radius={12} style={{ width: 76 }} />
                          <View style={{ flex: 1, gap: 2 }}>
                            <T v="bodyStrong">{it.name}</T>
                            {it.description && <T v="small" tone="ink2" lines={2}>{it.description}</T>}
                            <View style={{ flexDirection: "row", gap: 8, alignItems: "center", marginTop: 2 }}>
                              <T v="bodyStrong">{money(it.price, p.currency)}</T>
                              {it.soldOut ? <T v="small" tone="ink3">Sold out</T> : it.left != null ? <T v="small" tone="accent">{it.left} left</T> : null}
                            </View>
                          </View>
                          {!out && (
                            <Pressable testID="quick-add" accessibilityRole="button" accessibilityLabel={`Add ${it.name}`} onPress={() => quickAdd(it)} hitSlop={6}
                              style={{ alignSelf: "center", width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: n ? colors.accent : colors.line, backgroundColor: n ? colors.accent : colors.white, alignItems: "center", justifyContent: "center" }}>
                              {n ? <T v="small" tone="white">{n}</T> : <Plus size={18} color={colors.ink} strokeWidth={1.75} />}
                            </Pressable>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            </ScrollView>
            {count > 0 && (
              <BottomBar>
                <Button testID="view-basket" title={`View basket · ${count} ${count === 1 ? "item" : "items"} · ${money(basketSubtotal(basket.lines), basket.currency)}`} onPress={() => router.push("/(customer)/basket")} />
              </BottomBar>
            )}
          </>
        )}
      </Async>
    </View>
  );
}

function Pill({ label }: { label: string }) {
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: 6, paddingHorizontal: 8, height: 22, justifyContent: "center" }}>
      <T v="caption" style={{ color: colors.ink }}>{label}</T>
    </View>
  );
}

const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Europe/London" }).replace(":00", "").replace(" ", "") : "");

function dropWindow(d: { orderCutoff?: string; collectionStart?: string; collectionEnd?: string; deliveryEnabled?: boolean }) {
  const cutoff = hm(d.orderCutoff);
  return `order by ${cutoff}, collect ${hm(d.collectionStart)}–${hm(d.collectionEnd)}${d.deliveryEnabled ? ", or delivery" : ""}`;
}
