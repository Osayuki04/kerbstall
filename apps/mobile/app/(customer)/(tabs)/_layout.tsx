import { useQuery } from "@tanstack/react-query";
import { Tabs } from "expo-router";
import { CalendarDays, Home, MessageCircle, Search, User } from "lucide-react-native";
import { colors } from "@plug/ui-tokens";
import { api, unwrap } from "@/lib/api";
import { tabIcon as icon, tabScreenOptions } from "@/components/tabs";


export default function CustomerTabs() {
  const badges = useQuery({ queryKey: ["badges"], queryFn: () => unwrap(api.GET("/v1/me/badges")) as Promise<{ inbox?: number; notifications?: number }>, refetchInterval: 30_000 });
  return (
    <Tabs
      screenOptions={tabScreenOptions}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon(Home), tabBarButtonTestID: "tab-home" }} />
      <Tabs.Screen name="explore" options={{ title: "Explore", tabBarIcon: icon(Search), tabBarButtonTestID: "tab-explore" }} />
      <Tabs.Screen name="bookings" options={{ title: "Bookings", tabBarIcon: icon(CalendarDays), tabBarButtonTestID: "tab-bookings" }} />
      <Tabs.Screen name="inbox" options={{ title: "Inbox", tabBarIcon: icon(MessageCircle), tabBarBadge: badges.data?.inbox || undefined, tabBarBadgeStyle: { backgroundColor: colors.green }, tabBarButtonTestID: "tab-inbox" }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: icon(User), tabBarButtonTestID: "tab-account" }} />
    </Tabs>
  );
}
