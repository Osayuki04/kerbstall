import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActionSheetIOS, Alert, Linking, Modal, Platform, Pressable, View } from "react-native";
import { CalendarCheck, MessageCircle, MoreHorizontal, Phone, ShoppingBag, X } from "lucide-react-native";
import { toE164 } from "@plug/api-client";
import { errorText, showError } from "@/components/biz";
import { Async, Avatar, Badge, Button, Card, Chip, Chips, Empty, Field, Header, IconButton, LinkText, Screen, Section, Stat, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Profile = Schemas["ClientServiceClientProfile"];
const WARN = new Set(["Missed visits", "Not seen lately"]);
const SUGGESTED = ["VIP", "Sensitive scalp", "Prefers mornings", "Allergies", "Family"];

/** B34 Client profile: visits, spend, no-shows, notes, tags and history, with message and book again. */
export default function Client() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { id: businessId, p, food, business } = useBiz();
  const key = ["client", businessId, id];
  const client = useQuery({ queryKey: key, queryFn: () => unwrap(api.GET("/v1/business/{businessId}/clients/{clientId}", { params: p({ clientId: id }) })) });
  const [editing, setEditing] = useState<"notes" | "details" | "tags" | null>(null);

  const update = useMutation({
    mutationFn: (body: Schemas["ClientServiceClientUpdate"]) => unwrap(api.PATCH("/v1/business/{businessId}/clients/{clientId}", { params: p({ clientId: id }), body })),
    onSuccess: (c) => { qc.setQueryData(key, c); void qc.invalidateQueries({ queryKey: ["clients", businessId] }); setEditing(null); },
  });
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/v1/business/{businessId}/clients/{clientId}", { params: p({ clientId: id }) })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["clients", businessId] }); router.back(); },
    onError: showError,
  });
  const message = useMutation({
    mutationFn: (c: Profile) => unwrap(api.POST("/v1/business/{businessId}/conversations", { params: p(), body: { customerId: c.customerId, phone: c.customerId ? undefined : c.phone, name: c.name } })),
    onSuccess: (cv) => router.push({ pathname: "/(business)/conversation/[id]", params: { id: cv.id! } }),
    onError: showError,
  });

  const more = (c: Profile) => {
    const options = [c.canEditContact ? "Edit details" : null, "Tags", c.phone ? "Call" : null, "Remove client", "Cancel"].filter(Boolean) as string[];
    const pick = (label: string) => {
      if (label === "Edit details") setEditing("details");
      if (label === "Tags") setEditing("tags");
      if (label === "Call") void Linking.openURL(`tel:${c.phone}`);
      if (label === "Remove client") Alert.alert(`Remove ${c.name}?`, "Their past bookings and orders stay in your records.", [{ text: "Cancel", style: "cancel" }, { text: "Remove", style: "destructive", onPress: () => remove.mutate() }]);
    };
    if (Platform.OS === "ios") ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: options.length - 1, destructiveButtonIndex: options.indexOf("Remove client") }, (i) => pick(options[i]!));
    else Alert.alert(c.name ?? "Client", undefined, options.map((o) => ({ text: o, style: o === "Cancel" ? "cancel" as const : o === "Remove client" ? "destructive" as const : "default" as const, onPress: () => pick(o) })));
  };

  return (
    <Screen>
      <Async q={client}>
        {(c) => (
          <View style={{ gap: 16 }}>
            <Header right={<IconButton icon={MoreHorizontal} label="More" onPress={() => more(c)} />} />
            <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
              <Avatar name={c.name} size={60} />
              <View style={{ flex: 1, gap: 4 }}>
                <T v="title">{c.name}</T>
                <T v="small" tone="ink2">{[c.since, c.phone].filter(Boolean).join(" · ")}</T>
                {(c.tags?.length ?? 0) > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{c.tags!.map((t) => <Badge key={t} label={t} kind={WARN.has(t) ? "warn" : c.autoTags?.includes(t) ? "positive" : "neutral"} />)}</View>}
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}><Stat label={food ? "Orders" : "Visits"} value={String(c.visits ?? 0)} /></View>
              <View style={{ flex: 1 }}><Stat label="Spent" value={c.spendLabel ?? "0"} /></View>
              <View style={{ flex: 1 }}><Stat label={food ? "Not collected" : "No-shows"} value={String(c.noShows ?? 0)} /></View>
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {c.canMessage !== false && <Button kind="secondary" style={{ flex: 1 }} icon={MessageCircle} title="Message" loading={message.isPending} onPress={() => message.mutate(c)} />}
              {!c.canMessage && c.phone && <Button kind="secondary" style={{ flex: 1 }} icon={Phone} title="Call" onPress={() => void Linking.openURL(`tel:${c.phone}`)} />}
              <Button style={{ flex: 1 }} title={food ? "New order" : "Book again"} onPress={() => router.push({ pathname: "/(business)/add-booking", params: { clientId: c.id! } })} />
            </View>
            {c.nextVisit && <T v="small" tone="accent">Next: {c.nextVisit}</T>}

            <Card tint>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <T v="small" tone="ink2">Notes</T>
                <LinkText label="Edit" onPress={() => setEditing("notes")} />
              </View>
              <T v="body" tone={c.notes ? "ink" : "ink3"}>{c.notes || `Only you${business?.name ? ` and your team at ${business.name}` : ""} see this. Add preferences, allergies or anything to remember.`}</T>
            </Card>

            <Section title="History">
              {(c.history?.length ?? 0) === 0 ? <Empty title="Nothing yet" body="Their bookings and orders show up here." /> : (
                <View>
                  {c.history!.map((h, i) => (
                    <Pressable key={`${h.type}-${h.id}`} accessibilityRole="button" accessibilityLabel={`${h.title}, ${h.when}, ${h.status}, ${h.amountLabel}`}
                      onPress={() => h.type === "order" ? router.push({ pathname: "/(business)/order/[id]", params: { id: h.id! } }) : router.push({ pathname: "/(business)/appointment/[id]", params: { id: h.id! } })}
                      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                      <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
                        {h.type === "order" ? <ShoppingBag size={20} color={colors.ink2} strokeWidth={1.75} /> : <CalendarCheck size={20} color={colors.ink2} strokeWidth={1.75} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <T v="bodyStrong">{h.title}</T>
                        <T v="caption" tone="ink2">{h.when} · {h.status}</T>
                      </View>
                      <T v="bodyStrong">{h.amountLabel}</T>
                    </Pressable>
                  ))}
                </View>
              )}
            </Section>

            <EditSheet c={c} mode={editing} onClose={() => setEditing(null)} saving={update.isPending} error={update.isError ? errorText(update.error) : null} onSave={(b) => update.mutate(b)} country={business?.country ?? "GB"} />
          </View>
        )}
      </Async>
    </Screen>
  );
}

function EditSheet({ c, mode, onClose, onSave, saving, error, country }: {
  c: Profile; mode: "notes" | "details" | "tags" | null; onClose: () => void; onSave: (b: Schemas["ClientServiceClientUpdate"]) => void; saving: boolean; error: string | null; country: string;
}) {
  const [notes, setNotes] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState("");
  useEffect(() => {
    if (!mode) return;
    setNotes(c.notes ?? ""); setName(c.name ?? ""); setPhone(c.phone ?? ""); setEmail(c.email ?? ""); setTags(c.customTags ?? []); setNewTag("");
  }, [mode, c]);
  const e164 = phone ? toE164(phone, country) : null;
  const toggle = (t: string) => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t]);
  const title = mode === "notes" ? "Notes" : mode === "tags" ? "Tags" : "Client details";
  const ok = mode !== "details" || (!!name.trim() && (!phone || !!e164));

  return (
    <Modal visible={!!mode} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: 20, gap: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <T v="heading">{title}</T>
          <IconButton icon={X} label="Close" onPress={onClose} />
        </View>
        {mode === "notes" && <Field label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={2000} style={{ minHeight: 140 }} autoFocus />}
        {mode === "details" && (
          <>
            <Field label="Name" value={name} onChangeText={setName} />
            <Field label="Mobile" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={phone && !e164 ? "Enter a full mobile number." : null} />
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          </>
        )}
        {mode === "tags" && (
          <>
            <Chips>{[...new Set([...SUGGESTED, ...tags])].map((t) => <Chip key={t} label={t} on={tags.includes(t)} onPress={() => toggle(t)} />)}</Chips>
            <Field label="Add a tag" value={newTag} onChangeText={setNewTag} maxLength={24} returnKeyType="done"
              onSubmitEditing={() => { const t = newTag.trim(); if (t && !tags.includes(t) && tags.length < 10) setTags([...tags, t]); setNewTag(""); }} />
            <T v="caption" tone="ink3">Regular, Reliable, New and Not seen lately are added for you from their visits.</T>
          </>
        )}
        {error && <T v="small" tone="danger" accessibilityRole="alert">{error}</T>}
        <Button title="Save" disabled={!ok} loading={saving}
          onPress={() => onSave(mode === "notes" ? { notes } : mode === "tags" ? { tags } : { name: name.trim(), phone: e164 ?? undefined, email: email.trim() || undefined })} />
      </View>
    </Modal>
  );
}
