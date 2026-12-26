import { Alert, Linking, View } from "react-native";
import { Mail, Phone, Trash2 } from "lucide-react-native";
import { errorText } from "@/components/biz";
import { useSiteMessageAction, useSiteMessages, type SiteMessage } from "@/components/SiteDesign";
import { Async, Badge, Button, Card, Empty, Header, Screen, Segmented, T } from "@/components/ui";
import { useState } from "react";

/** What people sent from the site's contact and sign-up forms. */
export default function SiteMessages() {
  const q = useSiteMessages();
  const act = useSiteMessageAction();
  const [tab, setTab] = useState<"contact" | "signup">("contact");
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Header title="Messages" />
      <Async q={q}>
        {(inbox) => {
          const list = (inbox.messages ?? []).filter((m) => (tab === "signup" ? m.kind === "signup" : m.kind !== "signup"));
          return (
            <>
              <Segmented options={[{ key: "contact", label: `Messages${inbox.unread ? ` (${inbox.unread})` : ""}` }, { key: "signup", label: `Sign-ups (${inbox.signups ?? 0})` }]}
                value={tab} onChange={setTab} />
              {list.length === 0 ? (
                <Empty title={tab === "signup" ? "No sign-ups yet" : "No messages yet"}
                  body={tab === "signup" ? "Add a sign-up section to your site to collect emails for drops and news." : "Add a contact form section to your site and messages land here."} />
              ) : list.map((m) => <MessageCard key={m.id} m={m} busy={act.isPending}
                onRead={(read) => act.mutate({ kind: "read", id: m.id!, read })}
                onDelete={() => Alert.alert("Delete this?", undefined, [{ text: "Keep", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => act.mutate({ kind: "delete", id: m.id! }) }])} />)}
              {act.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(act.error)}</T>}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}

function MessageCard({ m, busy, onRead, onDelete }: { m: SiteMessage; busy: boolean; onRead: (read: boolean) => void; onDelete: () => void }) {
  const when = m.createdAt ? new Date(m.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  const contact = m.kind !== "signup";
  return (
    <Card tint={contact && !m.read}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <T v="bodyStrong" style={{ flex: 1 }} lines={1}>{m.name || m.email || m.phone || "Someone"}</T>
        {contact && !m.read && <Badge label="New" kind="solid" />}
      </View>
      <T v="caption" tone="ink3">{[when, m.page ? `from /${m.page === "home" ? "" : m.page}` : null].filter(Boolean).join(" · ")}</T>
      {m.message && <T v="body">{m.message}</T>}
      {(m.email || m.phone) && <T v="small" tone="ink2">{[m.email, m.phone].filter(Boolean).join(" · ")}</T>}
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        {m.email && <Button small kind="secondary" icon={Mail} title="Email" onPress={() => { if (contact && !m.read) onRead(true); void Linking.openURL(`mailto:${m.email}`); }} />}
        {m.phone && <Button small kind="secondary" icon={Phone} title="Call" onPress={() => { if (contact && !m.read) onRead(true); void Linking.openURL(`tel:${m.phone!.replace(/[^\d+]/g, "")}`); }} />}
        {contact && <Button small kind="ghost" title={m.read ? "Mark unread" : "Mark read"} disabled={busy} onPress={() => onRead(!m.read)} />}
        <Button small kind="ghost" icon={Trash2} title="Delete" disabled={busy} onPress={onDelete} />
      </View>
    </Card>
  );
}
