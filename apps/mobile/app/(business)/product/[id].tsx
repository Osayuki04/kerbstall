import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Camera } from "lucide-react-native";
import { money } from "@plug/api-client";
import { DarkCard, errorText, showError } from "@/components/biz";
import { Button, Chip, Field, Header, LinkText, List, Photo, Row, Screen, Section, Stepper, T, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { pickAndUpload } from "@/lib/upload";

const ALLERGENS = ["celery", "gluten", "crustaceans", "eggs", "fish", "lupin", "milk", "molluscs", "mustard", "nuts", "peanuts", "sesame", "soya", "sulphites"];
const DIETARY = ["vegetarian", "vegan", "halal", "gluten_free", "dairy_free"];
const label = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const pounds = (minor?: number) => (minor ? (minor / 100).toFixed(2) : "");
const minor = (s: string) => Math.round((parseFloat(s) || 0) * 100);

/** B32 Edit item: photo, stock, price and cost, profit per plate, what goes in it, allergens and alerts. */
export default function EditProduct() {
  const { id: productId } = useLocalSearchParams<{ id: string }>();
  const isNew = productId === "new";
  const qc = useQueryClient();
  const { id, p, business, currency } = useBiz();
  const product = useQuery({ queryKey: ["product", id, productId], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/products/{productId}", { params: p({ productId }) })), enabled: !isNew });
  const profit = useQuery({ queryKey: ["profit", id, productId], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/products/{productId}/profit", { params: p({ productId }) })), enabled: !isNew });
  const supplies = useQuery({ queryKey: ["supplies", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/supplies", { params: p() })) });
  const stock = useQuery({ queryKey: ["stock", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/stock", { params: p() })), enabled: !isNew });
  const stockRow = stock.data?.find((s) => s.productId === productId && !s.variantId);

  const [name, setName] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [description, setDescription] = useState("");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [dietary, setDietary] = useState<string[]>([]);
  const [trackStock, setTrackStock] = useState(true);
  const [qty, setQty] = useState(0);
  const [lowAt, setLowAt] = useState("5");
  const [active, setActive] = useState(true);
  const [recipe, setRecipe] = useState<Record<string, string>>({});

  useEffect(() => {
    const d = product.data;
    if (!d) return;
    setName(d.name ?? ""); setPhotos(d.photos ?? []); setPrice(pounds(d.price)); setCost(pounds(d.cost));
    setDescription(d.description ?? ""); setAllergens(d.allergens ?? []); setDietary(d.dietary ?? []);
    setTrackStock(d.trackStock !== false); setActive(d.active !== false);
  }, [product.data]);
  useEffect(() => { if (stockRow) { setQty(stockRow.qty ?? 0); if (stockRow.lowAt !== undefined) setLowAt(String(stockRow.lowAt)); } }, [stockRow]);
  useEffect(() => {
    const r = profit.data?.recipe;
    if (r) setRecipe(Object.fromEntries(r.map((x) => [x.supplyId!, String(x.qtyPerUnit ?? "")])));
  }, [profit.data?.recipe]);

  const kind = business?.type === "products" ? "product" : "food";
  const save = useMutation({
    mutationFn: async () => {
      const body = {
        kind, name: name.trim(), photos, price: minor(price), cost: cost ? minor(cost) : undefined, description: description.trim(),
        allergens, dietary, trackStock, active, lowAt: Number(lowAt) || undefined,
      };
      const saved = isNew
        ? await unwrap(api.POST("/v1/business/{businessId}/products", { params: p(), body: { ...body, initialQty: trackStock ? qty : undefined } }))
        : await unwrap(api.PATCH("/v1/business/{businessId}/products/{productId}", { params: p({ productId }), body }));
      if (!isNew && trackStock && (qty !== stockRow?.qty || Number(lowAt) !== stockRow?.lowAt)) {
        await unwrap(api.PUT("/v1/business/{businessId}/stock", { params: p(), body: { productId, qty, lowAt: Number(lowAt) || undefined } }));
      }
      const items = Object.entries(recipe).filter(([, v]) => parseFloat(v) > 0).map(([supplyId, v]) => ({ supplyId, qtyPerUnit: parseFloat(v) }));
      if (items.length || profit.data?.recipe?.length) {
        await unwrap(api.PUT("/v1/business/{businessId}/products/{productId}/recipe", { params: p({ productId: saved.id! }), body: items as never }));
      }
      return saved;
    },
    onSuccess: () => {
      for (const k of ["stock", "product", "profit", "board", "drops"]) void qc.invalidateQueries({ queryKey: [k, id] });
      router.back();
    },
  });
  const remove = useMutation({
    mutationFn: () => api.DELETE("/v1/business/{businessId}/products/{productId}", { params: p({ productId }) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["stock", id] }); router.back(); },
    onError: showError,
  });
  const describe = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/assistant/describe", { params: p(), body: { kind: "product", id: isNew ? undefined : productId, notes: [name, description].filter(Boolean).join(". ") } })),
    onSuccess: (a) => a.text && setDescription(a.text),
    onError: showError,
  });

  const pr = minor(price);
  const c = cost ? minor(cost) : profit.data?.cost ?? 0;
  const perPlate = pr - c;
  const margin = pr > 0 ? Math.round((perPlate / pr) * 100) : 0;
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <Screen bottom={<Button testID="save-product" title={isNew ? "Add item" : "Save"} disabled={!name.trim() || pr <= 0} loading={save.isPending} onPress={() => save.mutate()} />}>
      <Header title={isNew ? "New item" : "Edit item"} />
      <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
        <Pressable accessibilityRole="button" accessibilityLabel={photos[0] ? "Change photo" : "Add a photo"} onPress={async () => {
          try { const up = await pickAndUpload("product_photo", { square: true }); if (up) setPhotos([up.url, ...photos.slice(1)]); } catch (e) { showError(e); }
        }}>
          {photos[0] ? <Photo uri={photos[0]} height={72} radius={12} style={{ width: 72 }} /> : (
            <View style={{ width: 72, height: 72, borderRadius: 12, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}><Camera size={22} color={colors.ink2} strokeWidth={1.75} /></View>
          )}
        </Pressable>
        <View style={{ flex: 1 }}><Field testID="product-name" label="Name" value={name} onChangeText={setName} placeholder="Jollof rice & chicken" /></View>
      </View>

      <List>
        <Toggle label="Track stock" sub="Sells out automatically when it reaches 0" value={trackStock} onChange={setTrackStock} />
        {trackStock && (
          <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10 }}>
            <View style={{ flex: 1 }}><T v="bodyStrong">In stock</T><T v="small" tone="ink2">Updates automatically as orders come in</T></View>
            <Stepper label="in stock" value={qty} onChange={setQty} max={9999} />
          </View>
        )}
      </List>

      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}><Field testID="product-price" label="Selling price" value={price} onChangeText={(v) => setPrice(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" placeholder="9.00" /></View>
        <View style={{ flex: 1 }}><Field label="Cost to make" value={cost} onChangeText={(v) => setCost(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" placeholder={profit.data?.costSource === "recipe" ? pounds(profit.data.cost) : "3.20"} hint="Ingredients and packaging" /></View>
      </View>

      {pr > 0 && (
        <DarkCard>
          <View style={{ flexDirection: "row" }}>
            {[
              ["Profit per plate", money(perPlate, currency)],
              ["Margin", `${margin}%`],
              ["Last 30 days", money(profit.data?.revenueLast30Days ?? 0, currency)],
            ].map(([k, v]) => (
              <View key={k} style={{ flex: 1, gap: 2 }}>
                <T v="caption" tone="white" style={{ opacity: 0.7 }}>{k}</T>
                <T v="title" tone="white">{v}</T>
              </View>
            ))}
          </View>
        </DarkCard>
      )}

      {(supplies.data?.length ?? 0) > 0 && (
        <Section title="What goes in it" action={<LinkText label="Supplies" onPress={() => router.push("/(business)/supplies")} />}>
          <List>
            {supplies.data!.map((s) => (
              <Row key={s.id} title={s.name ?? ""} sub={s.costPerUnit ? `${money(s.costPerUnit, currency)} per ${s.unit}` : undefined}
                right={<View style={{ width: 110, flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <View style={{ flex: 1 }}><Field accessibilityLabel={`${s.name} per item`} value={recipe[s.id!] ?? ""} onChangeText={(v) => setRecipe({ ...recipe, [s.id!]: v.replace(/[^\d.]/g, "") })} keyboardType="decimal-pad" placeholder="0" style={{ minHeight: 40 }} /></View>
                  <T v="caption" tone="ink2">{s.unit}</T>
                </View>} />
            ))}
          </List>
        </Section>
      )}

      <View style={{ gap: 6 }}>
        <Field label="Description" value={description} onChangeText={setDescription} multiline maxLength={500} />
        <LinkText label={describe.isPending ? "Writing" : "Write it for me"} onPress={() => describe.mutate()} />
      </View>

      <Section title="Allergens">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{ALLERGENS.map((a) => <Chip key={a} label={label(a)} on={allergens.includes(a)} onPress={() => toggle(allergens, setAllergens, a)} />)}</View>
      </Section>
      <Section title="Dietary">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{DIETARY.map((a) => <Chip key={a} label={label(a)} on={dietary.includes(a)} onPress={() => toggle(dietary, setDietary, a)} />)}</View>
      </Section>

      <List>
        {trackStock && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
            <View style={{ flex: 1 }}><T v="bodyStrong">Low stock alert</T><T v="small" tone="ink2">When {lowAt || "5"} or fewer are left</T></View>
            <View style={{ width: 80 }}><Field accessibilityLabel="Low stock level" value={lowAt} onChangeText={(v) => setLowAt(v.replace(/\D/g, ""))} keyboardType="number-pad" style={{ minHeight: 40 }} /></View>
          </View>
        )}
        <Toggle label="On sale" sub="Off hides it from your shop" value={active} onChange={setActive} />
      </List>

      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
      {!isNew && <Button kind="danger" title="Delete item" onPress={() => Alert.alert(`Delete ${name}?`, "Past orders keep their details.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => remove.mutate() }])} />}
      {describe.data?.usage && <T v="caption" tone="ink3" center>{describe.data.usage.remaining} assistant requests left today</T>}
    </Screen>
  );
}
