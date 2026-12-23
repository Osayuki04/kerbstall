import { useQuery } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import { View } from "react-native";
import {
  BarChart3, Bell, Crown, Globe, Inbox, Layers, Link2, MapPin, MessageSquareText, Package, QrCode, Settings, ShieldCheck, Sparkles,
  Star, Tag, UsersRound, Wallet, Wrench, type LucideIcon,
} from "lucide-react-native";
import { Avatar, Badge, List, Row, Screen, Section, T, colors, Header } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Item = { title: string; sub?: string; icon: LucideIcon; to: Href; show?: boolean; badge?: number };

/** Everything that isn't a tab: growth tools, running the business, and settings. Opened from the avatar on Today. */
export default function More() {
  const { id, p, business, food, role, can } = useBiz();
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
        { title: "Plug Pro", sub: business?.pro ? "Active" : undefined, icon: Crown, to: "/(business)/plan", show: owner },
      ],
    },
    {
      title: "You",
      items: [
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
          <T v="small" tone="ink2">{business?.pro ? "Plug Pro" : "Free plan"} · {role === "owner" ? "Owner" : role === "manager" ? "Manager" : "Team"}</T>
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
    </Screen>
  );
}
