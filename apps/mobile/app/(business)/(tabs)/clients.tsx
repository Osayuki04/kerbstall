import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Search, Users, X } from "lucide-react-native";
import { toE164 } from "@plug/api-client";
import { TabTitle, errorText } from "@/components/biz";
import { Async, Avatar, Badge, Button, Chip, Chips, Empty, Field, IconButton, List, Row, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Filter = "all" | "regulars" | "new" | "lapsed";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" }, { key: "regulars", label: "Regulars" }, { key: "new", label: "New" }, { key: "lapsed", label: "Not seen lately" },
];

/** B15 Clients: search, filters with counts, and everyone who has booked or ordered. */
export default function Clients() {
  const { id, p } = useBiz();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [adding, setAdding] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const list = useQuery({
    queryKey: ["clients", id, filter, debounced],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/clients", { params: { ...p(), query: { filter, q: debounced || undefined } } })),
    placeholderData: (prev) => prev,
  });
  const counts = (list.data?.counts ?? {}) as Record<string, number>;

  return (
    <Screen refreshing={list.isRefetching} onRefresh={() => void list.refetch()}>
      <TabTitle title="Clients" sub={list.data ? `${list.data.total ?? 0} people` : undefined} onAdd={() => setAdding(true)} addLabel="Add a client" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 14 }}>
        <Search size={18} color={colors.ink3} strokeWidth={1.75} />
        <TextInput testID="client-search" accessibilityLabel="Search clients" value={q} onChangeText={setQ} placeholder="Search by name or phone" placeholderTextColor={colors.ink3} style={{ flex: 1, height: 46, fontFamily: "Geist_400Regular", fontSize: 15, color: colors.ink }} />
      </View>
      <Chips>
        {FILTERS.map((f) => <Chip key={f.key} label={counts[f.key] !== undefined ? `${f.label} · ${counts[f.key]}` : f.label} on={filter === f.key} onPress={() => setFilter(f.key)} />)}
      </Chips>
      <Async q={list} empty={(d) => (d.clients?.length ? null : <Empty icon={Users} title={debounced ? "No one matches" : "No clients yet"} body={debounced ? "Try a different name or number." : "Clients appear here after their first booking or order."} />)}>
        {(d) => (
          <List>
            {(d.clients ?? []).map((c) => (
              <Row key={c.id} testID={`client-${c.id}`}
                left={<Avatar name={c.name} />}
                title={c.name ?? c.phone ?? "Client"}
                sub={c.subtitle}
                right={<View style={{ alignItems: "flex-end", gap: 4 }}>
                  <T v="small" tone="ink2">{c.spendLabel}</T>
                  {c.tags?.[0] && <Badge label={c.tags[0]} kind="neutral" />}
                </View>}
                onPress={() => router.push({ pathname: "/(business)/client/[id]", params: { id: c.id! } })}
              />
            ))}
          </List>
        )}
      </Async>
      <AddClient visible={adding} onClose={() => setAdding(false)} />
    </Screen>
  );
}

function AddClient({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const { id, p, business } = useBiz();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const e164 = phone ? toE164(phone, business?.country ?? "GB") : null;
  const save = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/clients", { params: p(), body: { name: name.trim(), phone: e164 ?? undefined, notes: notes.trim() || undefined } })),
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: ["clients", id] });
      setName(""); setPhone(""); setNotes("");
      onClose();
      router.push({ pathname: "/(business)/client/[id]", params: { id: c.id! } });
    },
  });
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: 20, gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T v="title">Add a client</T>
          <IconButton icon={X} label="Close" onPress={onClose} />
        </View>
        <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" />
        <Field label="Mobile" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={phone && !e164 ? "Enter a full mobile number." : null} />
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Preferences, allergies, anything useful" />
        <View style={{ flex: 1 }} />
        {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
        <Button title="Save client" disabled={!name.trim() || (!!phone && !e164)} loading={save.isPending} onPress={() => save.mutate()} />
      </SafeAreaView>
    </Modal>
  );
}
