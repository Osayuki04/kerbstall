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

/** C08 "Book a service" row: square photo, name, tagline and distance, availability in green. */
export function BusinessRow({ b }: { b: Card }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${b.name}. ${b.tagline ?? ""}. ${b.availability ?? ""}`} onPress={() => openBusiness(b)} style={({ pressed }) => ({ flexDirection: "row", gap: 14, alignItems: "center", paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
      <Photo uri={b.coverUrl ?? b.logoUrl} height={72} radius={12} style={{ width: 72 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <T v="heading" lines={1} style={{ flexShrink: 1 }}>{b.name}</T>
          {b.verified && <BadgeCheck size={15} color={colors.green} strokeWidth={1.75} />}
        </View>
        <T v="small" tone="ink2" lines={1}>{[b.tagline, b.distanceLabel].filter(Boolean).join(" · ")}</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {b.availability && <T v="small" tone="green" style={{ fontFamily: "DMSans_600SemiBold" }}>{b.availability}</T>}
          {b.ratingCount ? <><Star size={12} color={colors.ink} fill={colors.ink} /><T v="caption">{b.rating?.toFixed(1)}</T></> : null}
        </View>
      </View>
      <ChevronRight size={18} color={colors.ink3} strokeWidth={1.75} />
    </Pressable>
  );
}

/** C08 "Today's drops near you" card: photo with plates-left pill, dish, cook and cut-off. */
export function DropTile({ d, width = 240 }: { d: DropCard; width?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${d.title} from ${d.businessName}. ${d.label}`} onPress={() => router.push({ pathname: "/(customer)/shop/[slug]", params: { slug: d.businessSlug!, drop: d.dropId! } })} style={{ width, gap: 4 }}>
      <View>
        <Photo uri={d.coverUrl} height={width * 0.66} radius={16} />
        {d.platesLeft != null && <View style={{ position: "absolute", top: 10, left: 10 }}><Badge label={d.platesLeft === 0 ? "Sold out" : `${d.platesLeft} left`} kind="cream" /></View>}
      </View>
      <T v="heading" lines={1} style={{ marginTop: 6 }}>{d.title}</T>
      <T v="small" tone="ink2" lines={1}>{[d.businessName, d.distanceLabel].filter(Boolean).join(" · ")}</T>
      <T v="small" tone="green" style={{ fontFamily: "DMSans_600SemiBold" }} lines={1}>{d.orderCutoff ? `Order by ${time(d.orderCutoff)}` : d.label}{d.fromPrice ? ` · from ${money(d.fromPrice, d.currency)}` : ""}</T>
    </Pressable>
  );
}

export function BusinessTile({ b, width = 200 }: { b: Card; width?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={b.name} onPress={() => openBusiness(b)} style={{ width, gap: 4 }}>
      <Photo uri={b.coverUrl} height={width * 0.7} radius={16} />
      <T v="heading" lines={1} style={{ marginTop: 6 }}>{b.name}</T>
      <T v="small" tone="ink2" lines={1}>{[b.ratingCount ? `${b.rating?.toFixed(1)} (${b.ratingCount})` : "New", b.distanceLabel].filter(Boolean).join(" · ")}</T>
    </Pressable>
  );
}
