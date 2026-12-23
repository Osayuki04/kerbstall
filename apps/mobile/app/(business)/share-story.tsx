import { useMutation, useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { Check, Copy, Link2, QrCode, Share2 } from "lucide-react-native";
import { errorText, showError } from "@/components/biz";
import { Async, Button, Card, Chip, Chips, Empty, Header, Row, Screen, Section, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { shareImage } from "@/lib/share";

const TEMPLATES = [
  { key: "menu", label: "Menu" },
  { key: "item", label: "Single item" },
  { key: "sold_out_soon", label: "Sold out soon" },
] as const;
type Template = (typeof TEMPLATES)[number]["key"];
type Channel = "snapchat" | "instagram" | "whatsapp" | "tiktok" | "link";

const CHANNEL_LABEL: Record<string, string> = { snapchat: "Snapchat", instagram: "Instagram", whatsapp: "WhatsApp", tiktok: "TikTok", link: "Link", qr: "QR code" };
const TARGET_LABEL: Record<string, string> = { profile: "Your page", drop: "Drop", service: "Service", shop: "Shop", product: "Product" };

/** B28 Share to story. With a drop: the story card, its templates and the channels. Without: every story link and what it brought in. */
export default function ShareStory() {
  const { dropId } = useLocalSearchParams<{ dropId?: string }>();
  return dropId ? <DropStory dropId={dropId} /> : <StoryLinks />;
}

function DropStory({ dropId }: { dropId: string }) {
  const { id, p } = useBiz();
  const [template, setTemplate] = useState<Template>("menu");
  const [productId, setProductId] = useState<string | undefined>();
  const [copied, setCopied] = useState(false);

  const drop = useQuery({ queryKey: ["drop", id, dropId], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/drops/{dropId}", { params: p({ dropId }) })) });
  const story = (channel: Channel) =>
    unwrap(api.GET("/v1/business/{businessId}/drops/{dropId}/story", { params: { ...p({ dropId }), query: { template, productId: template === "item" ? productId : undefined, channel } } }));
  const card = useQuery({ queryKey: ["story", id, dropId, template, productId], queryFn: () => story("link"), enabled: drop.data?.status !== "draft" });

  const share = useMutation({
    mutationFn: async (channel: Channel) => {
      const c = await story(channel);
      await shareImage(c.imageEndpoint!, `plug-${c.code}`, c.url);
    },
    onError: showError,
  });

  if (drop.data?.status === "draft") {
    return (
      <Screen>
        <Header title="Share your drop" />
        <Empty title="Publish first" body="People can only order once the drop is live. Publish it, then share it." action={<Button title="Open drop" onPress={() => router.replace({ pathname: "/(business)/drops/new", params: { id: dropId } })} />} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="Share your drop" />
      <Async q={card}>
        {(c) => (
          <View style={{ gap: 16 }}>
            <View accessible accessibilityLabel={`Story card: ${c.businessName}, ${c.title}. ${c.line}. ${c.linkLabel}`}
              style={{ alignSelf: "center", width: 240, aspectRatio: 9 / 16, borderRadius: 24, overflow: "hidden", backgroundColor: c.brandColour ?? colors.accent }}>
              {c.imageUrl && <Image source={c.imageUrl} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />}
              <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(27,29,24,0.28)" }]} />
              <View style={{ padding: 14, gap: 2 }}>
                <T v="caption" style={{ color: colors.white }}>{c.businessName}</T>
                <T v="title" style={{ color: colors.white }} lines={2}>{c.title}</T>
              </View>
              <View style={{ marginTop: "auto", padding: 14, alignItems: "center", gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.white, borderRadius: 16, paddingHorizontal: 12, height: 30 }}>
                  <Link2 size={14} color={colors.ink} strokeWidth={1.75} />
                  <T v="small" style={{ fontWeight: "600" }}>{c.linkLabel}</T>
                </View>
                <T v="caption" style={{ color: colors.white }}>{c.line}</T>
              </View>
            </View>

            <Chips>{TEMPLATES.map((t) => <Chip key={t.key} label={t.label} on={template === t.key} onPress={() => { setTemplate(t.key); if (t.key === "item" && !productId) setProductId(drop.data?.items?.[0]?.productId); }} />)}</Chips>
            {template === "item" && (drop.data?.items?.length ?? 0) > 1 && (
              <Chips>{drop.data!.items!.map((i) => <Chip key={i.productId} label={i.name ?? ""} on={productId === i.productId} onPress={() => setProductId(i.productId)} />)}</Chips>
            )}

            <Button kind="primary" title="Share to Snapchat" loading={share.isPending && share.variables === "snapchat"} onPress={() => share.mutate("snapchat")} />
            <Button kind="secondary" title="Share to Instagram" loading={share.isPending && share.variables === "instagram"} onPress={() => share.mutate("instagram")} />
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Button kind="secondary" small style={{ flex: 1 }} title="Save image" loading={share.isPending && share.variables === "link"} onPress={() => share.mutate("link")} />
              <Button kind="secondary" small style={{ flex: 1 }} icon={copied ? Check : Copy} title={copied ? "Copied" : "Copy link"}
                onPress={async () => { await Clipboard.setStringAsync(c.url ?? ""); setCopied(true); }} />
            </View>
            <Button kind="secondary" small title="Send on WhatsApp" icon={Share2}
              onPress={async () => { const s = await story("whatsapp"); await Share.share({ message: `${s.title}: ${s.line}. Order here ${s.url}` }); }} />
            {share.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(share.error)}</T>}
            <T v="caption" tone="ink3" style={{ textAlign: "center" }}>Each channel gets its own link, so you can see where orders came from.</T>
          </View>
        )}
      </Async>
    </Screen>
  );
}

function StoryLinks() {
  const { id, p, currency } = useBiz();
  const links = useQuery({ queryKey: ["story-links", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/story-links", { params: p() })) });
  const drops = useQuery({ queryKey: ["drops", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/drops", { params: p() })) });
  const live = drops.data?.find((d) => d.status === "live");
  const create = useMutation({
    mutationFn: (channel: Channel) => unwrap(api.POST("/v1/business/{businessId}/story-links", { params: p(), body: { target: "profile", channel } })),
    onSuccess: async (l) => { void links.refetch(); await Share.share({ message: l.url ?? "", url: l.url }); },
    onError: showError,
  });

  return (
    <Screen>
      <Header title="Story links" />
      <T v="small" tone="ink2">Put a link in your story or bio. Each one counts its clicks and the bookings and orders it brings in.</T>
      {live && <Row left={<Share2 size={20} color={colors.ink} strokeWidth={1.75} />} title={`Share ${live.title}`} sub="Story card with plates left" onPress={() => router.setParams({ dropId: live.id! })} chevron />}
      <Section title="Share your page">
        <Chips>{(["instagram", "snapchat", "tiktok", "whatsapp", "link"] as Channel[]).map((c) => <Chip key={c} label={CHANNEL_LABEL[c]!} onPress={() => create.mutate(c)} />)}</Chips>
      </Section>
      <Row left={<QrCode size={20} color={colors.ink} strokeWidth={1.75} />} title="QR code and posters" onPress={() => router.push("/(business)/qr")} chevron />
      <Section title="Your links">
        <Async q={links} empty={(d) => (d.length ? null : <Empty icon={Link2} title="No links yet" body="Share your page or a drop and the link shows up here." />)}>
          {(d) => (
            <View style={{ gap: 10 }}>
              {d.map((l) => (
                <Card key={l.id}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <T v="bodyStrong">{TARGET_LABEL[l.target ?? ""] ?? l.target} · {CHANNEL_LABEL[l.channel ?? ""] ?? l.channel}</T>
                    <T v="caption" tone="ink3">{l.shortUrl}</T>
                  </View>
                  <T v="small" tone="ink2">
                    {l.clicks} {l.clicks === 1 ? "click" : "clicks"} · {(l.orders ?? 0) + (l.bookings ?? 0)} {(l.orders ?? 0) + (l.bookings ?? 0) === 1 ? "sale" : "sales"} · {l.revenueLabel ?? currency}
                  </T>
                </Card>
              ))}
            </View>
          )}
        </Async>
      </Section>
    </Screen>
  );
}
