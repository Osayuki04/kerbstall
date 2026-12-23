import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { BadgeCheck, ChevronRight, Star } from "lucide-react-native";
import { money, time, type Schemas } from "@plug/api-client";
import { Badge, Photo, T, colors } from "./ui";

type Card = Schemas["SearchServiceCard"];
type DropCard = Schemas["SearchServiceDropCard"];

const isFood = (type?: string) => type === "food" || type === "products";

export function openBusiness(b: { slug?: string; type?: string }) {
  router.push({ pathname: isFood(b.type) ? "/(customer)/shop/[slug]" : "/(customer)/business/[slug]", params: { slug: b.slug! } });
}

/** C08 "Book a service" row: photo, name, what they do and how far, and the next free time in bold. */
export function BusinessRow({ b }: { b: Card }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${b.name}. ${b.tagline ?? ""}. ${b.availability ?? ""}`} onPress={() => openBusiness(b)} style={({ pressed }) => ({ flexDirection: "row", gap: 14, alignItems: "center", paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}>
      <Photo uri={b.coverUrl ?? b.logoUrl} height={76} radius={10} style={{ width: 76 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <T v="heading" lines={1} style={{ flexShrink: 1 }}>{b.name}</T>
          {b.verified && <BadgeCheck size={15} color={colors.ink} strokeWidth={1.8} accessibilityLabel="Verified" />}
        </View>
        <T v="small" tone="ink2" lines={1}>{[b.tagline, b.distanceLabel].filter(Boolean).join(" · ")}</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
          {b.availability && <T v="smallStrong" lines={1} style={{ flexShrink: 1 }}>{b.availability}</T>}
          {b.ratingCount ? <Rating value={b.rating} count={b.ratingCount} /> : null}
        </View>
      </View>
      <ChevronRight size={18} color={colors.ink3} strokeWidth={1.6} />
    </Pressable>
  );
}

function Rating({ value, count }: { value?: number; count?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }} accessibilityLabel={`Rated ${value?.toFixed(1)} from ${count} reviews`}>
      <Star size={11} color={colors.ink} fill={colors.ink} strokeWidth={0} />
      <T v="caption" num>{value?.toFixed(1)}</T>
      <T v="caption" tone="ink3" num>({count})</T>
    </View>
  );
}

/** C08 "Today's drops near you": a tall photo with plates left on it, then the dish, the cook and the cut-off. */
export function DropTile({ d, width = 240 }: { d: DropCard; width?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${d.title} from ${d.businessName}. ${d.label}`} onPress={() => router.push({ pathname: "/(customer)/shop/[slug]", params: { slug: d.businessSlug!, drop: d.dropId! } })} style={({ pressed }) => ({ width, gap: 2, opacity: pressed ? 0.8 : 1 })}>
      <View>
        <Photo uri={d.coverUrl} height={width * 1.1} radius={14} />
        {d.platesLeft != null && <View style={{ position: "absolute", top: 10, left: 10 }}><Badge label={d.platesLeft === 0 ? "Sold out" : `${d.platesLeft} left`} kind={d.platesLeft === 0 ? "neutral" : "outline"} /></View>}
      </View>
      <T v="heading" lines={1} style={{ marginTop: 10 }}>{d.title}</T>
      <T v="small" tone="ink2" lines={1}>{[d.businessName, d.distanceLabel].filter(Boolean).join(" · ")}</T>
      <T v="smallStrong" num lines={1}>{d.orderCutoff ? `Order by ${time(d.orderCutoff)}` : d.label}{d.fromPrice ? ` · from ${money(d.fromPrice, d.currency)}` : ""}</T>
    </Pressable>
  );
}

export function BusinessTile({ b, width = 200 }: { b: Card; width?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={b.name} onPress={() => openBusiness(b)} style={({ pressed }) => ({ width, gap: 2, opacity: pressed ? 0.8 : 1 })}>
      <Photo uri={b.coverUrl} height={width * 1.2} radius={14} />
      <T v="heading" lines={1} style={{ marginTop: 10 }}>{b.name}</T>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {b.ratingCount ? <Rating value={b.rating} count={b.ratingCount} /> : <T v="caption" tone="ink2">New</T>}
        {b.distanceLabel ? <T v="caption" tone="ink2">· {b.distanceLabel}</T> : null}
      </View>
    </Pressable>
  );
}
