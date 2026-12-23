import { useMutation } from "@tanstack/react-query";
import * as Application from "expo-application";
import { File, Paths } from "expo-file-system";
import { router } from "expo-router";
import * as Sharing from "expo-sharing";
import * as WebBrowser from "expo-web-browser";
import { Alert } from "react-native";
import { Download, FileText, Globe, KeyRound, Shield, Trash2 } from "lucide-react-native";
import { Header, List, Row, Screen, Section, T, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { config } from "@/lib/config";
import { clearSession } from "@/lib/session";
import { useSession } from "@/stores/session";

const COUNTRIES: Record<string, string> = { GB: "United Kingdom", NG: "Nigeria", GH: "Ghana" };
const I = (Icon: typeof Globe, color: string = colors.ink) => <Icon size={20} color={color} strokeWidth={1.75} />;

/** C23 Settings: country, offers, your data (export and delete), legal. */
export default function Settings() {
  const me = useSession((s) => s.me);
  const setMe = useSession((s) => s.setMe);
  const patch = useMutation({
    mutationFn: (body: { country?: string; marketingOptIn?: boolean }) => unwrap(api.PATCH("/v1/me", { body })),
    onSuccess: setMe,
  });
  const exportData = useMutation({
    mutationFn: async () => {
      const data = await unwrap(api.GET("/v1/me/export"));
      const file = new File(Paths.cache, "plug-data.json");
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(data, null, 2));
      await Sharing.shareAsync(file.uri, { mimeType: "application/json", dialogTitle: "Your Kerbstall data" });
    },
    onError: () => Alert.alert("Export failed", "Try again in a moment."),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const r = await api.DELETE("/v1/me");
      if (!r.response.ok) throw new Error("Your account was not deleted. Try again, or email support.");
      await clearSession();
      setMe(null);
      router.replace("/(auth)/welcome");
    },
    onError: (e) => Alert.alert("Account not deleted", e instanceof Error ? e.message : undefined),
  });

  const pickCountry = () =>
    Alert.alert("Country", "Prices and payment options follow this.", [
      ...Object.entries(COUNTRIES).map(([code, name]) => ({ text: name, onPress: () => patch.mutate({ country: code }) })),
      { text: "Cancel", style: "cancel" as const },
    ]);

  return (
    <Screen>
      <Header title="Settings" />
      <List>
        <Row left={I(Globe)} title="Country" right={COUNTRIES[me?.country ?? "GB"] ?? me?.country} onPress={pickCountry} chevron />
        <Row left={I(KeyRound)} title="Password" sub={me?.username ? `@${me.username}` : undefined} onPress={() => router.push("/change-password")} chevron />
      </List>
      <Toggle label="Offers from Kerbstall" sub="Now and then, never more than once a week" value={!!me?.marketingOptIn} onChange={(v) => patch.mutate({ marketingOptIn: v })} disabled={patch.isPending} />
      <Section title="Your data">
        <List>
          <Row left={I(Download)} title="Download your data" sub="Everything Kerbstall holds about you, as a file" right={exportData.isPending ? "Preparing" : undefined} onPress={() => exportData.mutate()} chevron />
          <Row
            left={I(Trash2, colors.danger)}
            title={<T tone="danger">Delete account</T>}
            sub="Removes your profile, bookings history and messages"
            onPress={() =>
              Alert.alert("Delete your account?", "This can't be undone. Upcoming bookings are cancelled. Businesses keep the records the law asks them to keep, without your name.", [
                { text: "Keep my account", style: "cancel" },
                { text: "Delete", style: "destructive", onPress: () => remove.mutate() },
              ])
            }
          />
        </List>
      </Section>
      <Section title="Legal">
        <List>
          <Row left={I(FileText)} title="Terms" onPress={() => void WebBrowser.openBrowserAsync(`${config.webUrl}/terms`)} chevron />
          <Row left={I(Shield)} title="Privacy" onPress={() => void WebBrowser.openBrowserAsync(`${config.webUrl}/privacy`)} chevron />
        </List>
      </Section>
      <T v="caption" tone="ink3" center>Kerbstall {Application.nativeApplicationVersion ?? ""}</T>
    </Screen>
  );
}
