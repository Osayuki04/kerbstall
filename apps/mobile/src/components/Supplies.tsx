import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Modal, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Info, Wheat, X } from "lucide-react-native";
import { money } from "@plug/api-client";
import { Dot, errorText } from "./biz";
import { Async, Button, Chip, Chips, Empty, Field, IconButton, List, Note, Row, T, colors } from "./ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Supply = Schemas["InventoryServiceSupplyView"];
const UNITS = ["kg", "g", "l", "ml", "each", "pack"];
const fmt = (n?: number) => (n === undefined ? "0" : Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, ""));

/** B33 Supplies: ingredients and packaging, how much is left, and a quick way to top up. */
export function Supplies({ adding, onAdded }: { adding: boolean; onAdded: () => void }) {
  const { id, p } = useBiz();
  const q = useQuery({ queryKey: ["supplies", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/supplies", { params: p() })) });
  const [editing, setEditing] = useState<Supply | null>(null);
  return (
    <View style={{ gap: 14 }}>
      <Async q={q} empty={(d) => (d.length ? null : <Empty icon={Wheat} title="No supplies yet" body="Add rice, chicken, boxes and the rest. Set how much each plate uses and stock goes down as you sell." />)}>
        {(d) => (
          <List>
            {d.map((s) => (
              <Row key={s.id} testID={`supply-${s.id}`}
                left={<Dot color={s.low ? colors.ink : colors.accent} />}
                title={s.name ?? ""}
                sub={s.usedIn?.length ? `Uses in ${s.usedIn.join(", ")}` : s.costPerUnit ? `${money(s.costPerUnit)} per ${s.unit}` : undefined}
                right={<View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <T v="bodyStrong">{fmt(s.qtyOnHand)}{s.unit && s.unit !== "each" ? ` ${s.unit}` : ""}</T>
                  {s.low && <Button small kind="primary" title="Reorder" onPress={() => setEditing(s)} />}
                </View>}
                onPress={() => setEditing(s)}
              />
            ))}
          </List>
        )}
      </Async>
      <Note icon={Info}>Supplies go down automatically as you sell. We'll tell you before you run out.</Note>
      <SupplySheet visible={adding || !!editing} supply={editing} onClose={() => { setEditing(null); onAdded(); }} />
    </View>
  );
}

function SupplySheet({ visible, supply, onClose }: { visible: boolean; supply: Supply | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { id, p } = useBiz();
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("kg");
  const [qty, setQty] = useState("");
  const [low, setLow] = useState("");
  const [cost, setCost] = useState("");
  const [topUp, setTopUp] = useState("");
  const key = supply?.id ?? "new";
  const [loaded, setLoaded] = useState<string | null>(null);
  if (visible && loaded !== key) {
    setLoaded(key);
    setName(supply?.name ?? "");
    setUnit(supply?.unit ?? "kg");
    setQty(supply ? fmt(supply.qtyOnHand) : "");
    setLow(supply?.lowAt !== undefined ? fmt(supply.lowAt) : "");
    setCost(supply?.costPerUnit ? (supply.costPerUnit / 100).toFixed(2) : "");
    setTopUp("");
  }
  const close = () => { setLoaded(null); onClose(); };
  const body = () => ({
    name: name.trim(),
    unit,
    qtyOnHand: (parseFloat(qty) || 0) + (parseFloat(topUp) || 0),
    lowAt: low ? parseFloat(low) : undefined,
    costPerUnit: cost ? Math.round(parseFloat(cost) * 100) : undefined,
  });
  const save = useMutation({
    mutationFn: () => supply?.id
      ? unwrap(api.PATCH("/v1/business/{businessId}/supplies/{id}", { params: p({ id: supply.id }), body: body() }))
      : unwrap(api.POST("/v1/business/{businessId}/supplies", { params: p(), body: body() })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["supplies", id] }); close(); },
  });
  const remove = useMutation({
    mutationFn: () => api.DELETE("/v1/business/{businessId}/supplies/{id}", { params: p({ id: supply!.id! }) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["supplies", id] }); close(); },
  });
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: 20, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T v="title">{supply ? supply.name : "Add a supply"}</T>
          <IconButton icon={X} label="Close" onPress={close} />
        </View>
        {supply?.low && (
          <View style={{ gap: 6 }}>
            <Field testID="top-up" label={`Add to stock (${unit})`} value={topUp} onChangeText={setTopUp} keyboardType="decimal-pad" autoFocus placeholder="How much did you buy?" />
          </View>
        )}
        <Field label="Name" value={name} onChangeText={setName} placeholder="Long grain rice" />
        <Chips>{UNITS.map((u) => <Chip key={u} label={u} on={unit === u} onPress={() => setUnit(u)} />)}</Chips>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1 }}><Field label="In stock" value={qty} onChangeText={setQty} keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Warn me at" value={low} onChangeText={setLow} keyboardType="decimal-pad" /></View>
        </View>
        <Field label={`Cost per ${unit} (optional)`} value={cost} onChangeText={setCost} keyboardType="decimal-pad" hint="Used to work out profit per plate." />
        <View style={{ flex: 1 }} />
        {(save.isError || remove.isError) && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error ?? remove.error)}</T>}
        <Button testID="save-supply" title="Save" disabled={!name.trim()} loading={save.isPending} onPress={() => save.mutate()} />
        {supply && <Button kind="danger" title="Remove" onPress={() => Alert.alert(`Remove ${supply.name}?`, undefined, [{ text: "Cancel", style: "cancel" }, { text: "Remove", style: "destructive", onPress: () => remove.mutate() }])} />}
      </SafeAreaView>
    </Modal>
  );
}
