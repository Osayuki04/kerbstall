import { useQuery } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import { Alert, View } from "react-native";
import {
  BarChart3, Bell, Crown, Globe, Inbox, KeyRound, Layers, Link2, LogOut, MapPin, MessageSquareText, Package, QrCode, Repeat, Settings, ShieldCheck, Sparkles, Star, Tag, UserPen, UsersRound, Wallet, Wrench, type LucideIcon,
} from "lucide-react-native";
import { Avatar, Badge, Button, List, Row, Screen, Section, T, colors, Header } from "@/components/ui";
import { clearSession } from "@/lib/session";
import { useSession } from "@/stores/session";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Item = { title: string; sub?: string; icon: LucideIcon; to: Href; show?: boolean; badge?: number };

/** Everything that isn't a tab: growth tools, running the business, and settings. Opened from the avatar on Today. */
export default function More() {
  const { id, p, business, food, role, can } = useBiz();
  const { me, setMe, setMode } = useSession();
  const unread = useQuery({
    queryKey: ["inbox-unread", id],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/inbox/unread", { params: p() })) as Promise<{ unread?: number }>,
    enabled: can("all_bookings"),
  });
  const owner = role === "owner";
  const sections: { title: string; items: Item[] }[] = [
    {
      title: "Messages",
      items: [
        { title: "Inbox", icon: Inbox, to: "/(business)/inbox", show: can("all_bookings"), badge: unread.data?.unread },
        { title: "Automatic messages", sub: "Reminders, receipts and review requests", icon: Bell, to: "/(business)/automations", show: owner },
        { title: "Assistant", sub: "Your week, descriptions and replies", icon: Sparkles, to: "/(business)/assistant", show: can("all_bookings") },
      ],
    },
    {
      title: "Grow",
      items: [
        { title: "Story links", sub: "Share and see what each link brings in", icon: Link2, to: "/(business)/share-story", show: can("edit_services") },
        { title: "QR code and posters", icon: QrCode, to: "/(business)/qr" },
        { title: "Discount codes", icon: Tag, to: "/(business)/codes", show: can("edit_services") },
        { title: "Bundles & add-ons", icon: Layers, to: "/(business)/bundles", show: can("edit_services") },
        { title: food ? "Meal plans" : "Packages & memberships", icon: Package, to: "/(business)/packages", show: can("edit_services") },
        { title: "Reviews", icon: Star, to: "/(business)/reviews" },
        { title: "Insights", icon: BarChart3, to: "/(business)/insights", show: can("all_bookings") },
      ],
    },
    {
      title: "Run",
      items: [
        { title: food ? "Supplies" : "Services", icon: Wrench, to: food ? "/(business)/supplies" : "/(business)/services", show: can("edit_services") },
        { title: "Food safety", icon: ShieldCheck, to: "/(business)/food-safety", show: food && owner },
        { title: "Team", icon: UsersRound, to: "/(business)/staff", show: owner },
        { title: "Locations", icon: MapPin, to: "/(business)/locations", show: owner },
        { title: "Payments", icon: Wallet, to: "/(business)/payments", show: can("payouts") },
        { title: "Domain & themes", icon: Globe, to: "/(business)/domain", show: owner },
        { title: "Kerbstall Pro", sub: business?.pro ? "Active" : undefined, icon: Crown, to: "/(business)/plan", show: owner },
      ],
    },
    {
      title: "You",
      items: [
        { title: "Your profile", sub: me?.name ?? undefined, icon: UserPen, to: "/(customer)/account/edit" },
        { title: "Password", icon: KeyRound, to: "/change-password" },
        { title: "Settings", icon: Settings, to: "/(business)/settings" },
        { title: "Help", icon: MessageSquareText, to: "/(customer)/account/help" },
      ],
    },
  ];

  return (
    <Screen>
      <Header />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={business?.name} src={business?.logoUrl} size={52} />
        <View style={{ flex: 1 }}>
          <T v="heading">{business?.name}</T>
          <T v="small" tone="ink2">{business?.pro ? "Kerbstall Pro" : "Free plan"} · {role === "owner" ? "Owner" : role === "manager" ? "Manager" : "Team"}</T>
        </View>
      </View>
      {sections.map((s) => {
        const items = s.items.filter((i) => i.show !== false);
        if (!items.length) return null;
        return (
          <Section key={s.title} title={s.title}>
            <List>
              {items.map((i) => (
                <Row key={i.title} title={i.title} sub={i.sub} onPress={() => router.push(i.to)} chevron
                  left={<i.icon size={20} color={colors.ink} strokeWidth={1.75} />}
                  right={i.badge ? <Badge kind="solid" label={String(i.badge)} /> : undefined} />
              ))}
            </List>
          </Section>
        );
      })}
      <List>
        <Row left={<Repeat size={20} color={colors.ink} strokeWidth={1.75} />} title="Switch to booking as a customer" chevron
          onPress={() => { setMode("customer"); router.replace("/(customer)/(tabs)"); }} />
      </List>
      <Button testID="log-out" kind="secondary" title="Log out" icon={LogOut} onPress={() => Alert.alert("Log out?", undefined, [
        { text: "Cancel", style: "cancel" },
        { text: "Log out", style: "destructive", onPress: async () => { await clearSession(); setMe(null); router.replace("/(auth)/welcome"); } },
      ])} />
    </Screen>
  );
}
