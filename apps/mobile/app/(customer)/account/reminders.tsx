import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { Linking, View } from "react-native";
import { Async, Button, Header, ListSkeleton, Note, Screen, Section, T, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { registerForPush } from "@/notifications";

const TOPICS = [
  { key: "reminders", label: "Booking reminders", sub: "The day before and two hours before" },
  { key: "orders", label: "Orders", sub: "When your food is ready or on its way" },
  { key: "messages", label: "Messages", sub: "Replies from businesses" },
  { key: "offers", label: "Offers and nudges", sub: "Codes from places you follow, a slot you nearly booked" },
] as const;
const CHANNELS = [
  { key: "push", label: "Push" },
  { key: "sms", label: "Text" },
  { key: "email", label: "Email" },
] as const;

/** C31 Reminders: what a reminder looks like on the lock screen, and which ones you get, by text, push or email. */
export default function Reminders() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notification-prefs"], queryFn: () => unwrap(api.GET("/v1/me/notification-preferences")) as Promise<Record<string, boolean>> });
  const perm = useQuery({ queryKey: ["push-permission"], queryFn: () => Notifications.getPermissionsAsync() });
  const set = useMutation({
    mutationFn: (p: { topic: string; channel: string; enabled: boolean }) => unwrap(api.PUT("/v1/me/notification-preferences", { body: p })) as Promise<Record<string, boolean>>,
    onMutate: (p) => {
      const prev = qc.getQueryData<Record<string, boolean>>(["notification-prefs"]);
      qc.setQueryData(["notification-prefs"], { ...prev, [`${p.topic}.${p.channel}`]: p.enabled });
      return { prev };
    },
    onError: (_e, _p, ctx) => qc.setQueryData(["notification-prefs"], ctx?.prev),
    onSuccess: (data) => qc.setQueryData(["notification-prefs"], data),
  });
  const pushOff = perm.data && perm.data.status !== "granted";

  return (
    <Screen>
      <Header title="Reminders and notifications" />
      <Preview />
      {pushOff && (
        <View style={{ gap: 8 }}>
          <Note>Notifications are off for Kerbstall on this phone, so reminders come by text instead.</Note>
          <Button
            title={perm.data?.canAskAgain ? "Turn on notifications" : "Open Settings"}
            kind="secondary"
            small
            onPress={async () => {
              if (perm.data?.canAskAgain) { await registerForPush(); void perm.refetch(); }
              else void Linking.openSettings();
            }}
          />
        </View>
      )}
      <Async q={q} skeleton={<ListSkeleton rows={4} />}>
        {(prefs) => (
          <View style={{ gap: 20 }}>
            {TOPICS.map((t) => (
              <Section key={t.key} title={t.label}>
                <T v="small" tone="ink2">{t.sub}</T>
                <View style={{ backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16 }}>
                  {CHANNELS.map((c) => (
                    <Toggle key={c.key} label={c.label} value={prefs[`${t.key}.${c.key}`] ?? true} onChange={(enabled) => set.mutate({ topic: t.key, channel: c.key, enabled })} />
                  ))}
                </View>
              </Section>
            ))}
            <T v="caption" tone="ink3">Messages about payments and cancellations always reach you, whatever you choose here.</T>
          </View>
        )}
      </Async>
    </Screen>
  );
}

/** The lock-screen reminder from C31, so people know what they are turning on. */
function Preview() {
  return (
    <View accessible accessibilityLabel="Example reminder: Your appointment is tomorrow, with Confirm and Cancel buttons" style={{ backgroundColor: colors.inverse, borderRadius: 20, padding: 14 }}>
      <View style={{ backgroundColor: "rgba(255,255,255,0.92)", borderRadius: 14, padding: 12, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 20, height: 20, borderRadius: 5, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
            <T v="caption" tone="white">p</T>
          </View>
          <T v="caption" tone="ink2" style={{ flex: 1 }}>KERBSTALL</T>
          <T v="caption" tone="ink3">now</T>
        </View>
        <View>
          <T v="bodyStrong">Your appointment is tomorrow</T>
          <T v="small" tone="ink2">Ivy Hair Studio, 1:30pm. Can you still make it?</T>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1, height: 36, borderRadius: 10, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}><T v="small" tone="white">Confirm</T></View>
          <View style={{ flex: 1, height: 36, borderRadius: 10, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" }}><T v="small">Cancel</T></View>
        </View>
      </View>
    </View>
  );
}
