import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Modal, Pressable, RefreshControl, View } from "react-native";
import { MessageCircle, PenSquare, X } from "lucide-react-native";
import { toE164 } from "@plug/api-client";
import { Dot, errorText } from "@/components/biz";
import { Avatar, Badge, Button, Chip, Chips, Empty, ErrorView, Field, Header, IconButton, ListSkeleton, Note, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Filter = "all" | "unread" | "plug" | "booking_page" | "whatsapp" | "archived";
const CHANNEL: Record<string, string> = { plug: "Kerbstall", booking_page: "Booking page", whatsapp: "WhatsApp" };

/** Short time for the inbox: 2m, 3h, Mon, 12 Sep. */
export function ago(iso: string | undefined, timeZone: string): string {
  if (!iso) return "";
  const t = new Date(iso);
  const mins = Math.round((Date.now() - t.getTime()) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h`;
  if (mins < 6 * 24 * 60) return t.toLocaleDateString("en-GB", { weekday: "short", timeZone });
  return t.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone });
}

/** B35 Inbox: Kerbstall app, booking page and WhatsApp messages in one list. */
export default function Inbox() {
  const qc = useQueryClient();
  const { id, p, timezone } = useBiz();
  const [filter, setFilter] = useState<Filter>("all");
  const [composing, setComposing] = useState(false);
  const list = useQuery({
    queryKey: ["conversations", id, filter],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/conversations", { params: { ...p(), query: { filter } } })),
    refetchInterval: 15000,
  });
  const unread = useQuery({
    queryKey: ["inbox-unread", id],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/inbox/unread", { params: p() })) as Promise<{ unread?: number }>,
    refetchInterval: 15000,
  });
  const n = unread.data?.unread ?? 0;
  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "unread", label: n ? `Unread · ${n}` : "Unread" },
    { key: "plug", label: "Kerbstall" },
    { key: "booking_page", label: "Booking page" },
    { key: "whatsapp", label: "WhatsApp" },
    { key: "archived", label: "Archived" },
  ];

  return (
    <Screen scroll={false}>
      <Header title="Inbox" large right={<IconButton icon={PenSquare} label="New message" onPress={() => setComposing(true)} />} />
      <Chips>{filters.map((f) => <Chip key={f.key} label={f.label} on={filter === f.key} onPress={() => setFilter(f.key)} />)}</Chips>
      {list.isLoading ? <ListSkeleton rows={5} /> : list.isError ? <ErrorView retry={() => list.refetch()} /> : (
        <FlatList
          data={list.data}
          keyExtractor={(c) => c.id!}
          refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => { void list.refetch(); void unread.refetch(); }} />}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.line }} />}
          renderItem={({ item: c }) => {
            const name = c.contact?.name ?? c.contact?.phone ?? "Customer";
            const isUnread = (c.unread ?? 0) > 0;
            return (
              <Pressable accessibilityRole="button" accessibilityLabel={`${name}${isUnread ? ", unread" : ""}. ${c.preview ?? ""}`}
                onPress={() => router.push({ pathname: "/(business)/conversation/[id]", params: { id: c.id! } })}
                style={{ flexDirection: "row", gap: 12, paddingVertical: 14, alignItems: "center" }}>
                <Avatar name={name} size={44} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <T v="bodyStrong" lines={1}>{name}</T>
                    {c.channel && <Badge kind="neutral" label={CHANNEL[c.channel] ?? c.channel} />}
                  </View>
                  <T v="small" tone={isUnread ? "ink" : "ink2"} lines={1}>{c.preview ?? (c.channel === "whatsapp" ? "WhatsApp chat" : "")}</T>
                </View>
                <View style={{ alignItems: "flex-end", gap: 6 }}>
                  <T v="caption" tone="ink3">{ago(c.lastMessageAt, timezone)}</T>
                  {isUnread ? <Dot /> : <View style={{ height: 8 }} />}
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={<Empty icon={MessageCircle} title={filter === "unread" ? "All caught up" : "No messages yet"} body={filter === "all" ? "When a customer messages you, it shows up here." : undefined} />}
          ListFooterComponent={<View style={{ paddingVertical: 16 }}><Note icon={MessageCircle}>Messages from your booking page, the Kerbstall app and WhatsApp all land here.</Note></View>}
        />
      )}
      <NewMessage open={composing} onClose={() => setComposing(false)} onStarted={(cid) => { setComposing(false); void qc.invalidateQueries({ queryKey: ["conversations", id] }); router.push({ pathname: "/(business)/conversation/[id]", params: { id: cid } }); }} />
    </Screen>
  );
}

function NewMessage({ open, onClose, onStarted }: { open: boolean; onClose: () => void; onStarted: (id: string) => void }) {
  const { p, business } = useBiz();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const e164 = toE164(phone, business?.country ?? "GB");
  const start = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/conversations", { params: p(), body: { name: name.trim() || undefined, phone: e164! } })),
    onSuccess: (c) => { setName(""); setPhone(""); onStarted(c.id!); },
  });
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: 20, gap: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <T v="heading">New message</T>
          <IconButton icon={X} label="Close" onPress={onClose} />
        </View>
        <Field label="Name" value={name} onChangeText={setName} placeholder="Optional" />
        <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={phone && !e164 ? "Enter a full mobile number." : null} />
        <T v="caption" tone="ink3">Goes by WhatsApp. If they haven't messaged you in the last day, WhatsApp sends a short notice first and your message follows when they reply.</T>
        {start.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(start.error)}</T>}
        <Button title="Start chat" disabled={!e164} loading={start.isPending} onPress={() => start.mutate()} />
      </View>
    </Modal>
  );
}
