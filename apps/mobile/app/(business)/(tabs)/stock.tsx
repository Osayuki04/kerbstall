import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Image, View } from "react-native";
import { Info, Package } from "lucide-react-native";
import { money } from "@plug/api-client";
import { TabTitle } from "@/components/biz";
import { Supplies } from "@/components/Supplies";
import { Async, Badge, Empty, List, Note, Row, Screen, Segmented, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Seg = "items" | "supplies";

/** B31 Stock: what is left of each item for sale, with low and sold-out flags; and B33 supplies. */
export default function Stock() {
  const { id, p, currency } = useBiz();
  const [seg, setSeg] = useState<Seg>("items");
  const [adding, setAdding] = useState(false);
  const stock = useQuery({ queryKey: ["stock", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/stock", { params: p() })) });
  const low = (stock.data ?? []).filter((s) => s.low || s.soldOut);

  return (
    <Screen refreshing={stock.isRefetching} onRefresh={() => void stock.refetch()}>
      <TabTitle title="Stock" addLabel={seg === "items" ? "Add an item" : "Add a supply"} onAdd={() => (seg === "items" ? router.push({ pathname: "/(business)/product/[id]", params: { id: "new" } }) : setAdding(true))} />
      <Segmented<Seg> options={[{ key: "items", label: "Items for sale" }, { key: "supplies", label: "Supplies" }]} value={seg} onChange={setSeg} />
      {seg === "supplies" ? <Supplies adding={adding} onAdded={() => setAdding(false)} /> : (
        <>
          {low.length > 0 && <Note icon={Info}>{low.length === 1 ? "1 item is" : `${low.length} items are`} running low: {low.map((l) => l.name).join(", ")}.</Note>}
          <Async q={stock} empty={(d) => (d.length ? null : <Empty icon={Package} title="Nothing for sale yet" body="Add your dishes or products with a price and how many you have." />)}>
            {(d) => (
              <List>
                {d.map((s) => (
                  <Row key={`${s.productId}-${s.variantId ?? ""}`} testID={`stock-${s.productId}`}
                    left={s.photo ? <Image source={{ uri: s.photo }} style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: colors.surface }} accessibilityIgnoresInvertColors /> : <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: colors.surface }} />}
                    title={`${s.name}${s.variantName ? ` · ${s.variantName}` : ""}`}
                    sub={`${money(s.price, s.currency ?? currency)} · sold ${s.soldLast7Days ?? 0} this week`}
                    right={<View style={{ alignItems: "flex-end", gap: 4 }}>
                      <T v="heading" tone={s.soldOut ? "ink3" : "ink"}>{s.qty ?? 0}</T>
                      {s.soldOut ? <Badge kind="solid" label="Sold out" /> : s.low ? <Badge kind="neutral" label="Low" /> : null}
                    </View>}
                    onPress={() => router.push({ pathname: "/(business)/product/[id]", params: { id: s.productId! } })}
                  />
                ))}
              </List>
            )}
          </Async>
        </>
      )}
    </Screen>
  );
}
