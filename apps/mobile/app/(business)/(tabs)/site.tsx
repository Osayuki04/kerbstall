import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, Share, View } from "react-native";
import { ArrowDown, ArrowUp, Check, ChevronRight, Copy, Eye, EyeOff, Globe, Link2, Plus, QrCode, Star } from "lucide-react-native";
import { TabTitle, errorText } from "@/components/biz";
import { SiteDesign, useSaveDraft, useSaveSite, useSite, useSiteAction, type Block, type SiteDoc } from "@/components/SiteDesign";
import { Async, Badge, Button, Card, Chip, Chips, IconButton, List, Row, Screen, Section, T, Toggle, colors } from "@/components/ui";
import { useBiz } from "@/lib/biz";


/** B18 Booking site: the live link, the site builder (template, colour, sections, publish), and links to the QR code, domain and preview. */
export default function SiteTab() {
  const { food } = useBiz();
  const site = useSite();
  const save = useSaveSite();
  const draft = useSaveDraft();
  const action = useSiteAction();
  const [copied, setCopied] = useState(false);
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

            {(s.unpublishedChanges || draft.isPending) && (
              <Card tint>
                <T v="bodyStrong">{draft.isPending ? "Saving…" : "Changes saved. Not live yet."}</T>
                <T v="small" tone="ink2">Publish to put them on your page.</T>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Button small kind="secondary" title="Discard" style={{ flex: 1 }} disabled={action.isPending}
                    onPress={() => Alert.alert("Discard changes?", "Your page goes back to what is live now.", [{ text: "Keep editing", style: "cancel" }, { text: "Discard", style: "destructive", onPress: () => action.mutate({ kind: "discard" }) }])} />
                  <Button small testID="publish" title="Publish" style={{ flex: 1 }} loading={action.isPending} disabled={draft.isPending} onPress={() => action.mutate({ kind: "publish" })} />
                </View>
                {action.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(action.error)}</T>}
              </Card>
            )}

            <SiteDesign site={s} />

            <Sections doc={(s.draft ?? {}) as SiteDoc} types={s.blockTypes ?? []} onChange={(doc) => draft.mutate(doc)} />
            {draft.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(draft.error)}</T>}

            <List>
              <Row left={I(QrCode)} title="QR code and posters" onPress={() => router.push("/(business)/qr")} chevron />
              <Row left={I(Globe)} title="Your own domain" sub={s.domain?.domain ?? (s.pro ? "Connect a domain" : "Part of Kerbstall Pro")} onPress={() => router.push("/(business)/domain")} chevron />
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

/** The page's sections in order: show or hide, move, open to edit, and add more. */
function Sections({ doc, types, onChange }: { doc: SiteDoc; types: { type?: string; name?: string; repeatable?: boolean }[]; onChange: (d: SiteDoc) => void }) {
  const blocks = doc.blocks ?? [];
  const name = (b: Block) => (b.props?.title as string) || types.find((t) => t.type === b.type)?.name || b.type || "";
  const set = (next: Block[]) => onChange({ ...doc, blocks: next });
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 1 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j]!, next[i]!];
    set(next);
  };
  const addable = types.filter((t) => t.type !== "hero" && (t.repeatable || !blocks.some((b) => b.type === t.type)));
  return (
    <Section title="Sections">
      <List>
        {blocks.map((b, i) => (
          <View key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 56 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${name(b)}`} onPress={() => router.push({ pathname: "/(business)/site-section", params: { id: b.id! } })}
              style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 14 }}>
              <T v="body" tone={b.enabled === false ? "ink3" : "ink"} lines={1} style={{ flexShrink: 1, textDecorationLine: b.enabled === false ? "line-through" : "none" }}>{name(b)}</T>
              <ChevronRight size={16} color={colors.ink3} strokeWidth={1.6} />
            </Pressable>
            {i > 0 && (
              <>
                <IconButton icon={ArrowUp} label={`Move ${name(b)} up`} onPress={() => move(i, -1)} />
                <IconButton icon={ArrowDown} label={`Move ${name(b)} down`} onPress={() => move(i, 1)} />
                <IconButton icon={b.enabled === false ? EyeOff : Eye} label={b.enabled === false ? `Show ${name(b)}` : `Hide ${name(b)}`}
                  onPress={() => set(blocks.map((x, j) => (j === i ? { ...x, enabled: x.enabled === false } : x)))} />
              </>
            )}
          </View>
        ))}
      </List>
      {addable.length > 0 && (
        <Chips>
          {addable.map((t) => (
            <Chip key={t.type} label={t.name ?? t.type ?? ""} icon={Plus} onPress={() => {
              const id = blocks.some((b) => b.id === t.type) ? `${t.type}-${Math.random().toString(36).slice(2, 6)}` : t.type!;
              set([...blocks, { id, type: t.type, enabled: true, props: {} }]);
            }} />
          ))}
        </Chips>
      )}
    </Section>
  );
}
