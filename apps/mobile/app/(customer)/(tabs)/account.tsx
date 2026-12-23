import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Alert, View } from "react-native";
import { Bell, CreditCard, Heart, HelpCircle, LogOut, Package, Settings, Store, Tag, UserPen } from "lucide-react-native";
import { Avatar, Button, List, Row, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { clearSession } from "@/lib/session";
import { useSession } from "@/stores/session";

const I = (Icon: typeof Bell) => <Icon size={20} color={colors.ink} strokeWidth={1.75} />;

/** C20 Account. */
export default function Account() {
  const { me, setMe, setMode, setBusiness } = useSession();
  const mine = useQuery({ queryKey: ["mine"], queryFn: () => unwrap(api.GET("/v1/business/mine")) as unknown as Promise<{ business: { id: string; name: string } }[]> });

  function switchToBusiness() {
    const first = mine.data?.[0];
    setMode("business");
    if (first) {
      setBusiness(first.business.id);
      router.replace("/(business)/(tabs)");
    } else router.replace("/(business-onboarding)");
  }

  return (
    <Screen>
      <View style={{ alignItems: "center", gap: 8, paddingTop: 24 }}>
        <Avatar name={me?.name} src={me?.avatarUrl} size={72} />
        <T v="title">{me?.name}</T>
        <T v="small" tone="ink2">{me?.phone}</T>
      </View>
      <List>
        <Row left={I(UserPen)} title="Edit profile" onPress={() => router.push("/(customer)/account/edit")} chevron />
        <Row left={I(CreditCard)} title="Payment methods" onPress={() => router.push("/(customer)/account/payment-methods")} chevron />
        <Row left={I(Heart)} title="Saved and following" onPress={() => router.push("/(customer)/account/saved")} chevron />
        <Row left={I(Tag)} title="Codes" onPress={() => router.push("/(customer)/account/codes")} chevron />
        <Row left={I(Package)} title="Packages and memberships" onPress={() => router.push("/(customer)/packages")} chevron />
      </List>
      <List>
        <Row left={I(Bell)} title="Reminders and notifications" onPress={() => router.push("/(customer)/account/reminders")} chevron />
        <Row left={I(Settings)} title="Settings" onPress={() => router.push("/(customer)/account/settings")} chevron />
        <Row left={I(HelpCircle)} title="Help and support" onPress={() => router.push("/(customer)/account/help")} chevron />
      </List>
      <List>
        <Row testID="switch-business" left={I(Store)} title={mine.data?.length ? "Switch to your business" : "Start selling on Kerbstall"} sub={mine.data?.[0]?.business.name} onPress={switchToBusiness} chevron />
      </List>
      <Button title="Log out" kind="secondary" icon={LogOut} onPress={() => Alert.alert("Log out?", undefined, [{ text: "Cancel", style: "cancel" }, { text: "Log out", style: "destructive", onPress: async () => { await clearSession(); setMe(null); router.replace("/(auth)/welcome"); } }])} />
    </Screen>
  );
}
