import { useQuery } from "@tanstack/react-query";
import { Tabs } from "expo-router";
import { Boxes, CalendarDays, ClipboardList, Globe, LayoutGrid, Users, Wallet } from "lucide-react-native";
import { colors } from "@plug/ui-tokens";
import { tabIcon as icon, tabScreenOptions } from "@/components/tabs";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

/**
 * Business tabs. Services: Today, Calendar, Clients, Site, Money. Food and products: Today, Orders, Stock, Site, Money.
 * All seven screens exist; the ones that do not fit the business are hidden with `href: null`.
 */
export default function BusinessTabs() {
  const { id, food, p, can } = useBiz();
  const pending = useQuery({
    queryKey: ["requests", id],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/booking-requests", { params: p() })),
    enabled: !!id && !food,
    refetchInterval: 60_000,
  });
  const requests = pending.data?.length ?? 0;
  const hide = { href: null } as const;
  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: icon(LayoutGrid), tabBarButtonTestID: "tab-today", tabBarBadge: requests || undefined, tabBarBadgeStyle: { backgroundColor: colors.green } }} />
      <Tabs.Screen name="calendar" options={food ? hide : { title: "Calendar", tabBarIcon: icon(CalendarDays), tabBarButtonTestID: "tab-calendar" }} />
      <Tabs.Screen name="clients" options={food ? hide : { title: "Clients", tabBarIcon: icon(Users), tabBarButtonTestID: "tab-clients" }} />
      <Tabs.Screen name="orders" options={food ? { title: "Orders", tabBarIcon: icon(ClipboardList), tabBarButtonTestID: "tab-orders" } : hide} />
      <Tabs.Screen name="stock" options={food ? { title: "Stock", tabBarIcon: icon(Boxes), tabBarButtonTestID: "tab-stock" } : hide} />
      <Tabs.Screen name="site" options={{ title: "Site", tabBarIcon: icon(Globe), tabBarButtonTestID: "tab-site" }} />
      <Tabs.Screen name="money" options={can("payouts") ? { title: "Money", tabBarIcon: icon(Wallet), tabBarButtonTestID: "tab-money" } : hide} />
    </Tabs>
  );
}
