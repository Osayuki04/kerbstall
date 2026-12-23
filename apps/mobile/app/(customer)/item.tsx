import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Check, X } from "lucide-react-native";
import { money } from "@plug/api-client";
import { BottomBar, Button, ErrorView, IconButton, Loading, Photo, Stepper, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { pickDrop, shopItems } from "@/lib/shop";
import { useBasket } from "@/stores/basket";

/** C27 Item: photo, description, allergens, size or flavour, add-ons, quantity, add to basket. */
export default function Item() {
  const { slug, productId, drop: dropParam } = useLocalSearchParams<{ slug: string; productId: string; drop?: string }>();
  const basket = useBasket();
  const q = useQuery({ queryKey: ["business", slug], queryFn: () => unwrap(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: slug } } })) });
  const drop = dropParam ? pickDrop(q.data, dropParam) : undefined;
  const item = shopItems(q.data, drop).find((i) => i.productId === productId);
  const [variantId, setVariantId] = useState<string>();
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [qty, setQty] = useState(1);

  if (q.isLoading) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}><Loading /></SafeAreaView>;
  if (q.isError || !q.data) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}><ErrorView retry={() => q.refetch()} /></SafeAreaView>;
  const p = q.data;
  if (!item) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: 20, gap: 16 }}>
        <IconButton icon={X} label="Close" onPress={() => router.back()} />
        <T tone="ink2">This item is no longer available.</T>
      </SafeAreaView>
    );
  }

  const currency = p.currency ?? "GBP";
  const variant = item.variants.find((v) => v.id === (variantId ?? item.variants[0]?.id));
  const chosen = item.addons.filter((a) => addonIds.includes(a.id!));
  const unit = item.price + (variant?.priceDelta ?? 0) + chosen.reduce((n, a) => n + (a.price ?? 0), 0);
  const already = basket.businessId === p.id ? basket.lines.filter((l) => l.productId === item.productId).reduce((n, l) => n + l.qty, 0) : 0;
  const max = item.left != null ? Math.max(0, item.left - already) : 20;
  const closed = drop ? !drop.takingOrders : false;
  const blocked = item.soldOut || closed || max === 0;

  const add = () => {
    const doAdd = () => {
      basket.add(
        { businessId: p.id!, businessName: p.name ?? "", businessSlug: p.slug!, currency, dropId: drop?.id },
        {
          productId: item.productId,
          variantId: variant?.id,
          addonIds,
          name: item.name,
          extras: [variant?.name, ...chosen.map((a) => a.name)].filter(Boolean).join(", ") || undefined,
          unitPrice: unit,
          photo: item.photo,
          max: item.left,
        },
        qty,
      );
      router.back();
    };
    if (basket.wouldReplace(p.id!, drop?.id)) {
      Alert.alert("Start a new basket?", `Your basket has items from ${basket.businessName}. Adding this empties it.`, [
        { text: "Keep it", style: "cancel" },
        { text: "Start new", style: "destructive", onPress: doAdd },
      ]);
    } else doAdd();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View>
          <Photo uri={item.photo} height={300} />
          <SafeAreaView edges={["top"]} style={{ position: "absolute", left: 16 }}>
            <IconButton icon={X} label="Close" onPress={() => router.back()} />
          </SafeAreaView>
        </View>
        <View style={{ padding: 20, gap: 12 }}>
          <T v="title">{item.name}</T>
          <T v="heading">{money(item.price + (variant?.priceDelta ?? 0), currency)}</T>
          {item.description && <T tone="ink2">{item.description}</T>}
          {item.dietary.length > 0 && <T v="small" tone="accent">{item.dietary.join(" · ")}</T>}
          <T v="caption" tone="ink3">
            {item.allergens.length ? `Contains: ${item.allergens.join(", ")}. ` : ""}Ask the seller about other allergies.
          </T>

          {item.variants.length > 0 && (
            <Group title="Choose one">
              {item.variants.map((v, i) => {
                const on = v.id === variant?.id;
                return (
                  <Option key={v.id} first={i === 0} label={v.name ?? ""} sub={v.priceDelta ? `${v.priceDelta > 0 ? "+" : ""}${money(v.priceDelta, currency)}` : undefined} on={on} radio onPress={() => setVariantId(v.id)} />
                );
              })}
            </Group>
          )}
          {item.addons.length > 0 && (
            <Group title="Add-ons">
              {item.addons.map((a, i) => {
                const on = addonIds.includes(a.id!);
                return (
                  <Option key={a.id} first={i === 0} label={a.name ?? ""} sub={`+${money(a.price, currency)}`} on={on} onPress={() => setAddonIds(on ? addonIds.filter((x) => x !== a.id) : [...addonIds, a.id!])} />
                );
              })}
            </Group>
          )}
          {!blocked && (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 4 }}>
              <T v="small" tone="ink2">Quantity{item.left != null ? ` (${max} left)` : ""}</T>
              <Stepper label="Quantity" value={qty} min={1} max={max} onChange={setQty} />
            </View>
          )}
        </View>
      </ScrollView>
      <BottomBar>
        <Button testID="add-to-basket" title={blocked ? (closed ? "Orders have closed" : "Sold out") : `Add ${qty} to basket · ${money(unit * qty, currency)}`} disabled={blocked} onPress={add} />
      </BottomBar>
    </View>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8, paddingTop: 4 }}>
      <T v="eyebrow" tone="ink3">{title}</T>
      <View style={{ backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16 }}>{children}</View>
    </View>
  );
}

function Option({ label, sub, on, radio, first, onPress }: { label: string; sub?: string; on: boolean; radio?: boolean; first: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole={radio ? "radio" : "checkbox"}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line }}
    >
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {sub && <T v="small" tone="ink2">{sub}</T>}
      </View>
      {radio ? (
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 6 : 1.5, borderColor: on ? colors.accent : colors.line }} />
      ) : (
        <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : colors.white, alignItems: "center", justifyContent: "center" }}>
          {on && <Check size={16} color={colors.white} strokeWidth={2} />}
        </View>
      )}
    </Pressable>
  );
}
