import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Alert, Share, View } from "react-native";
import { Check, Copy, Eye, FileText, Globe, Image as ImageIcon, Inbox, LayoutTemplate, Link2, Palette, QrCode, Star } from "lucide-react-native";
import { TabTitle, errorText } from "@/components/biz";
import { useSaveDraft, useSaveSite, useSite, useSiteAction, useSiteMessages, useSitePreview, type SiteDoc } from "@/components/SiteDesign";
import { Async, Badge, Button, Card, IconButton, List, Row, Screen, T, Toggle, colors } from "@/components/ui";
import { useBiz } from "@/lib/biz";

/** B18 The site: its link, preview and publish, and the way into templates, pages, style, photos and messages. */
export default function SiteTab() {
  const { food } = useBiz();
  const site = useSite();
  const save = useSaveSite();
  const draft = useSaveDraft();
  const action = useSiteAction();
  const preview = useSitePreview();
  const messages = useSiteMessages();
  const [copied, setCopied] = useState(false);
  const I = (Icon: typeof Eye) => <Icon size={20} color={colors.ink} strokeWidth={1.75} />;

  const openPreview = () =>
    preview.mutate(undefined, {
      onSuccess: (p) => p.url && void WebBrowser.openBrowserAsync(p.url),
      onError: (e) => Alert.alert("Preview did not open", errorText(e)),
    });

  return (
    <Screen refreshing={site.isRefetching} onRefresh={() => { void site.refetch(); void messages.refetch(); }}>
      <TabTitle title={food ? "Shop" : "Site"} />
      <Async q={site}>
        {(s) => {
          const doc = (s.draft ?? {}) as SiteDoc;
          const pages = doc.pages ?? [];
          const sections = (doc.blocks?.length ?? 0) + pages.reduce((n, p) => n + (p.blocks?.length ?? 0), 0);
          const unread = messages.data?.unread ?? 0;
          return (
            <>
              <Card>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <T v="caption" tone="ink2" style={{ flex: 1 }}>Your site</T>
                  <Badge label={s.published ? "Live" : "Hidden"} kind={s.published ? "positive" : "neutral"} />
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <T v="heading" style={{ flex: 1 }} lines={1}>{(s.domain?.status === "active" ? s.domain.domain : s.url)?.replace(/^https?:\/\//, "")}</T>
                  <IconButton icon={copied ? Check : Copy} label={copied ? "Copied" : "Copy link"} onPress={async () => { await Clipboard.setStringAsync(s.url ?? ""); setCopied(true); }} />
                </View>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Button small kind="secondary" title="View site" icon={Globe} style={{ flex: 1 }} onPress={() => s.url && void WebBrowser.openBrowserAsync(s.url)} />
                  <Button small title="Share" style={{ flex: 1 }} onPress={() => void Share.share({ message: s.shortUrl ?? s.url ?? "", url: s.url })} />
                </View>
              </Card>

              {(s.unpublishedChanges || draft.isPending) && (
                <Card tint>
                  <T v="bodyStrong">{draft.isPending ? "Saving…" : "Changes saved. Not live yet."}</T>
                  <T v="small" tone="ink2">Preview them on your real site, then publish when you're happy.</T>
                  <Button small kind="secondary" title="Preview changes" icon={Eye} testID="preview" loading={preview.isPending} onPress={openPreview} />
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Button small kind="secondary" title="Discard" style={{ flex: 1 }} disabled={action.isPending}
                      onPress={() => Alert.alert("Discard changes?", "Your site goes back to what is live now.", [{ text: "Keep editing", style: "cancel" }, { text: "Discard", style: "destructive", onPress: () => action.mutate({ kind: "discard" }) }])} />
                    <Button small testID="publish" title="Publish" style={{ flex: 1 }} loading={action.isPending} disabled={draft.isPending} onPress={() => action.mutate({ kind: "publish" })} />
                  </View>
                  {action.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(action.error)}</T>}
                </Card>
              )}

              <List>
                <Row testID="site-templates" left={I(LayoutTemplate)} title="Templates" sub={`Ten designs for ${s.familyName ? `${s.familyName.toLowerCase()} businesses` : "your business"}, with your photos`}
                  onPress={() => router.push("/(business)/site-templates")} chevron />
                <Row testID="site-pages" left={I(FileText)} title="Pages and sections" sub={`Home${pages.length ? ` and ${pages.length} more ${pages.length === 1 ? "page" : "pages"}` : ""} · ${sections} sections`}
                  onPress={() => router.push("/(business)/site-pages")} chevron />
                <Row testID="site-style" left={I(Palette)} title="Style" sub="Brand colour, buttons, font and background" onPress={() => router.push("/(business)/site-style")} chevron />
                <Row left={I(ImageIcon)} title="Photos" sub={doc.media?.length ? `${doc.media.length} on your site` : "Upload photos for your sections"} onPress={() => router.push("/(business)/site-photos")} chevron />
                <Row left={I(Inbox)} title="Messages" sub="From your contact and sign-up forms" right={unread > 0 ? <Badge label={`${unread} new`} kind="solid" /> : undefined}
                  onPress={() => router.push("/(business)/site-messages")} chevron />
              </List>

              <List>
                <Row left={I(QrCode)} title="QR code and posters" onPress={() => router.push("/(business)/qr")} chevron />
                <Row left={I(Globe)} title="Your own domain" sub={s.domain?.domain ?? (s.pro ? "Connect a domain" : "Part of Kerbstall Pro")} onPress={() => router.push("/(business)/domain")} chevron />
                <Row left={I(Link2)} title="Story links" sub="Links for Instagram, TikTok and WhatsApp, with clicks and sales" onPress={() => router.push("/(business)/share-story")} chevron />
                <Row left={I(Star)} title="Reviews" onPress={() => router.push("/(business)/reviews")} chevron />
              </List>
              <Toggle label="Site is public" sub="Turn off to hide your site while you set up." value={!!s.published} onChange={(v) => save.mutate({ published: v })} />
              {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
