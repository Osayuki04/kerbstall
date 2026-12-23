import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Share, View } from "react-native";
import { Check, Copy, Eye, Globe, Link2, QrCode, Star } from "lucide-react-native";
import { TabTitle } from "@/components/biz";
import { SiteDesign, useSaveSite, useSite } from "@/components/SiteDesign";
import { Async, Badge, Button, Card, Field, IconButton, List, Row, Screen, Section, T, Toggle, colors } from "@/components/ui";
import { useBiz } from "@/lib/biz";

const SECTION_LABEL: Record<string, string> = {
  hero: "Cover photo and headline", services: "Services and prices", drops: "Menu drops", shop: "Shop", gallery: "Photos of your work", reviews: "Reviews",
  about: "About", location: "Location and hours", policies: "Booking policies", team: "Team", packages: "Packages and memberships",
};

/** B18 Booking site: the live link, theme, what shows on the page, and links to the QR code, domain and preview. */
export default function SiteTab() {
  const { food } = useBiz();
  const site = useSite();
  const save = useSaveSite();
  const [copied, setCopied] = useState(false);
  const [headline, setHeadline] = useState("");
  useEffect(() => { if (site.data?.headline !== undefined) setHeadline(site.data.headline ?? ""); }, [site.data?.headline]);
  const I = (Icon: typeof Eye) => <Icon size={20} color={colors.ink} strokeWidth={1.75} />;

  return (
    <Screen refreshing={site.isRefetching} onRefresh={() => void site.refetch()}>
      <TabTitle title={food ? "Shop" : "Booking site"} />
      <Async q={site}>
        {(s) => (
          <>
            <Card>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <T v="caption" tone="ink2" style={{ flex: 1 }}>Your page</T>
                <Badge label={s.published ? "Live" : "Hidden"} kind={s.published ? "positive" : "neutral"} />
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <T v="heading" style={{ flex: 1 }} lines={1}>{(s.domain?.status === "active" ? s.domain.domain : s.url)?.replace(/^https?:\/\//, "")}</T>
                <IconButton icon={copied ? Check : Copy} label={copied ? "Copied" : "Copy link"} onPress={async () => { await Clipboard.setStringAsync(s.url ?? ""); setCopied(true); }} />
              </View>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button small kind="secondary" title="Preview" icon={Eye} style={{ flex: 1 }} onPress={() => router.push("/(business)/site-preview")} />
                <Button small title="Share" style={{ flex: 1 }} onPress={() => void Share.share({ message: s.shortUrl ?? s.url ?? "", url: s.url })} />
              </View>
            </Card>

            <SiteDesign site={s} />

            <Section title="Headline">
              <Field value={headline} onChangeText={setHeadline} onBlur={() => headline !== (s.headline ?? "") && save.mutate({ headline })} placeholder="Knotless braids that last, in Birmingham" maxLength={120} />
            </Section>

            <Section title="On your page">
              <List>
                {(s.sections ?? []).map((sec) => (
                  <Toggle key={sec.type} label={SECTION_LABEL[sec.type ?? ""] ?? sec.type ?? ""} value={sec.enabled !== false}
                    onChange={(v) => save.mutate({ sections: (s.sections ?? []).map((x) => (x.type === sec.type ? { ...x, enabled: v } : x)) })} />
                ))}
              </List>
            </Section>

            <List>
              <Row left={I(QrCode)} title="QR code and posters" onPress={() => router.push("/(business)/qr")} chevron />
              <Row left={I(Globe)} title="Your own domain" sub={s.domain?.domain ?? (s.pro ? "Connect a domain" : "Part of Plug Pro")} onPress={() => router.push("/(business)/domain")} chevron />
              <Row left={I(Link2)} title="Story links" sub="Links for Instagram, TikTok and WhatsApp, with clicks and sales" onPress={() => router.push("/(business)/share-story")} chevron />
              <Row left={I(Star)} title="Reviews" onPress={() => router.push("/(business)/reviews")} chevron />
            </List>
            <Toggle label="Page is public" sub="Turn off to hide your page while you set up." value={!!s.published} onChange={(v) => save.mutate({ published: v })} />
          </>
        )}
      </Async>
    </Screen>
  );
}
