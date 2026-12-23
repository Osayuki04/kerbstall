import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Alert, View } from "react-native";
import { Building2, Clock, Crown, KeyRound, Landmark, LogOut, Repeat, ShieldCheck, Users } from "lucide-react-native";
import { Avatar, Badge, Button, Header, List, Row, Screen, Section, T, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { PROVIDER_LABEL, useAccounts, useBiz, useMine } from "@/lib/biz";
import { clearSession } from "@/lib/session";
import { useSession } from "@/stores/session";

/** B24 Settings: the business, hours, verification, payouts, notifications, switching and logging out. */
export default function Settings() {
  const qc = useQueryClient();
  const { business, role, can } = useBiz();
  const accounts = useAccounts();
  const mine = useMine();
  const { setMe, setMode, setBusiness } = useSession();
  const prefs = useQuery({ queryKey: ["notification-prefs"], queryFn: () => unwrap(api.GET("/v1/me/notification-preferences")) as Promise<Record<string, boolean>> });
  const setPref = useMutation({
    mutationFn: (v: { topic: string; enabled: boolean }) => unwrap(api.PUT("/v1/me/notification-preferences", { body: { topic: v.topic, channel: "push", enabled: v.enabled } })) as Promise<Record<string, boolean>>,
    onMutate: (v) => qc.setQueryData(["notification-prefs"], { ...prefs.data, [`${v.topic}.push`]: v.enabled }),
    onSuccess: (d) => qc.setQueryData(["notification-prefs"], d),
  });
  const acct = accounts.data?.accounts?.[0];
  const I = (Icon: typeof Clock) => <Icon size={20} color={colors.ink} strokeWidth={1.75} />;
  const on = (topic: string) => prefs.data?.[`${topic}.push`] !== false;

  return (
    <Screen>
      <Header title="Settings" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={business?.name} src={business?.logoUrl} size={52} />
        <View style={{ flex: 1, gap: 4 }}>
          <T v="heading">{business?.name}</T>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            {business?.verified && <Badge label="Verified" />}
            <T v="caption" tone="ink2">{business?.pro ? "Kerbstall Pro" : "Free plan"}</T>
          </View>
        </View>
      </View>
      <Section title="Business">
        <List>
          {role === "owner" && <Row left={I(Building2)} title="Business details" onPress={() => router.push("/(business)/details")} chevron />}
          {role !== "staff" && <Row left={I(Clock)} title="Opening hours" onPress={() => router.push("/(business)/hours")} chevron />}
          {role === "owner" && <Row left={I(ShieldCheck)} title="Verification and documents" onPress={() => router.push("/(business-onboarding)/review")} chevron />}
          {can("payouts") && <Row left={I(Landmark)} title="Payout account" sub={acct ? (acct.bankName ? `${acct.bankName} •• ${acct.bankLast4 ?? ""}` : PROVIDER_LABEL[acct.provider ?? ""]) : "Not set up"} onPress={() => router.push("/(business)/payments")} chevron />}
          {role === "owner" && <Row left={I(Users)} title="Team" onPress={() => router.push("/(business)/staff")} chevron />}
          {role === "owner" && <Row left={I(Crown)} title="Kerbstall Pro" sub={business?.pro ? "Active" : "Try it free for 14 days"} onPress={() => router.push("/(business)/plan")} chevron />}
        </List>
      </Section>
      <Section title="Notifications">
        <List>
          <Toggle label={business?.tabs === "food" ? "New orders" : "New bookings"} value={on("bookings")} onChange={(v) => setPref.mutate({ topic: "bookings", enabled: v })} />
          <Toggle label="Messages" value={on("messages")} onChange={(v) => setPref.mutate({ topic: "messages", enabled: v })} />
          <Toggle label="Weekly summary" sub="Monday morning round-up" value={on("summary")} onChange={(v) => setPref.mutate({ topic: "summary", enabled: v })} />
        </List>
      </Section>
      <List>
        {(mine.data?.length ?? 0) > 1 && <Row left={I(Repeat)} title="Switch business" onPress={() => Alert.alert("Switch to", undefined, [
          ...mine.data!.filter((m) => m.business.id !== business?.id).map((m) => ({ text: m.business.name ?? "", onPress: () => { setBusiness(m.business.id!); router.replace("/(business)/(tabs)"); } })),
          { text: "Cancel", style: "cancel" as const },
        ])} chevron />}
        <Row left={I(KeyRound)} title="Password" onPress={() => router.push("/change-password")} chevron />
        <Row left={I(Repeat)} title="Switch to booking as a customer" onPress={() => { setMode("customer"); router.replace("/(customer)/(tabs)"); }} chevron />
      </List>
      <Button kind="secondary" title="Log out" icon={LogOut} onPress={() => Alert.alert("Log out?", undefined, [{ text: "Cancel", style: "cancel" }, { text: "Log out", style: "destructive", onPress: async () => { await clearSession(); setMe(null); router.replace("/(auth)/welcome"); } }])} />
    </Screen>
  );
}
