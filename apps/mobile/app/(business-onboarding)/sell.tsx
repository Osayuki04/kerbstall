import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { View } from "react-native";
import { ShoppingBag, Scissors, UtensilsCrossed } from "lucide-react-native";
import { Choice, StepTop } from "@/components/biz";
import { Button, Chip, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useOnboarding, type SellType, type Setup } from "@/stores/onboarding";

const TYPES: { key: SellType; title: string; sub: string; icon: typeof Scissors }[] = [
  { key: "service", title: "Services", sub: "Hair, nails, barbering, training, photography", icon: Scissors },
  { key: "food", title: "Food", sub: "Home cooking, cakes, meal prep", icon: UtensilsCrossed },
  { key: "products", title: "Products", sub: "Handmade, beauty products, clothing", icon: ShoppingBag },
];

const SETUPS: { key: Setup; label: string }[] = [
  { key: "solo", label: "Just me" },
  { key: "team", label: "Me and a team" },
  { key: "multi_location", label: "More than one place" },
];

/** B02 What do you sell? Type, what kind, and how the business is set up. */
export default function Sell() {
  const d = useOnboarding();
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => unwrap(api.GET("/v1/public/categories")), staleTime: Infinity });
  const kind = d.type === "mixed" ? "service" : d.type;
  const options = (cats.data ?? []).filter((c) => c.kind === kind);
  const toggle = (key: string) => d.set({ categories: d.categories.includes(key) ? d.categories.filter((c) => c !== key) : [...d.categories, key].slice(0, 8) });

  return (
    <Screen bottom={<Button testID="sell-continue" title="Continue" disabled={d.categories.length === 0} onPress={() => router.push("/(business-onboarding)/details")} />}>
      <StepTop step={1} title="What do you sell?" body="You can add more later." />
      <View style={{ gap: 10 }} accessibilityRole="radiogroup">
        {TYPES.map((t) => (
          <Choice key={t.key} testID={`type-${t.key}`} title={t.title} sub={t.sub} icon={t.icon} on={d.type === t.key} onPress={() => d.set({ type: t.key, categories: [] })} />
        ))}
      </View>
      <View style={{ gap: 10 }}>
        <T v="small" tone="ink2">What kind?</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {options.map((c) => <Chip key={c.key} label={c.label ?? c.key ?? ""} on={d.categories.includes(c.key ?? "")} onPress={() => toggle(c.key ?? "")} />)}
        </View>
      </View>
      <View style={{ gap: 10 }}>
        <T v="small" tone="ink2">How is it set up?</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {SETUPS.map((s) => <Chip key={s.key} label={s.label} on={d.setup === s.key} onPress={() => d.set({ setup: s.key })} />)}
        </View>
      </View>
    </Screen>
  );
}
