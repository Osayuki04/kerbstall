import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { ArrowDown, ArrowUp, ChevronRight, Eye, EyeOff, Plus } from "lucide-react-native";
import { blocksOf, canAdd, addBlock, moveBlock, removePage, slugProblem, slugify, updateBlock, updatePage, type Block, type PageRef } from "@plug/api-client";
import { errorText } from "@/components/biz";
import { useSaveDraft, useSite, type BlockType, type SiteDoc } from "@/components/SiteDesign";
import { Async, Button, Field, Header, IconButton, List, Screen, Section, T, Toggle, colors } from "@/components/ui";

/** One page: its title, address and menu setting, and its sections in order. "home" is the home page. */
export default function SitePage() {
  const { page: param } = useLocalSearchParams<{ page: string }>();
  const page: PageRef = !param || param === "home" ? null : param;
  const site = useSite();
  const save = useSaveDraft();
  return (
    <Async q={site}>
      {(s) => {
        const doc = (s.draft ?? {}) as SiteDoc;
        const info = page === null ? null : doc.pages?.find((p) => p.id === page);
        if (page !== null && !info) return <Screen><Header title="Page" /><T>This page has gone. Go back to your pages.</T></Screen>;
        const types = s.blockTypes ?? [];
        return (
          <Screen>
            <Header title={info ? info.title || "Untitled" : "Home"} />
            {info && <PageSettings key={info.id} doc={doc} id={info.id!} reserved={s.reservedSlugs ?? ["book", "drops", "shop"]} onChange={(d) => save.mutate(d)} />}
            <Sections doc={doc} page={page} types={types} onChange={(d) => save.mutate(d)} />
            {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
            {info && (
              <Button kind="danger" title="Delete page" onPress={() => Alert.alert(`Delete the ${info.title} page?`, "Its sections go too.", [
                { text: "Keep", style: "cancel" },
                { text: "Delete", style: "destructive", onPress: () => { save.mutate(removePage(doc, info.id!)); router.back(); } },
              ])} />
            )}
          </Screen>
        );
      }}
    </Async>
  );
}

function PageSettings({ doc, id, reserved, onChange }: { doc: SiteDoc; id: string; reserved: readonly string[]; onChange: (d: SiteDoc) => void }) {
  const page = doc.pages!.find((p) => p.id === id)!;
  const [title, setTitle] = useState(page.title ?? "");
  const [slug, setSlug] = useState(page.slug ?? "");
  const problem = slugProblem(doc, slugify(slug), reserved, id);
  const changed = title.trim() !== (page.title ?? "") || slugify(slug) !== page.slug;
  return (
    <Section title="Page">
      <Field label="Title" value={title} maxLength={40} onChangeText={setTitle} />
      <Field label="Address" value={slug} maxLength={40} autoCapitalize="none" autoCorrect={false} onChangeText={setSlug}
        error={problem} hint={problem ? undefined : `Your site/${slugify(slug) || "…"}`} />
      {changed && (
        <Button small title="Save title and address" disabled={!title.trim() || !!problem}
          onPress={() => { const s = slugify(slug); setSlug(s); onChange(updatePage(doc, id, { title: title.trim(), slug: s })); }} />
      )}
      <Toggle label="Show in the menu" value={!!page.inNav} onChange={(v) => onChange(updatePage(doc, id, { inNav: v }))} />
    </Section>
  );
}

/** A section's name in the list: the title the owner gave it, otherwise its type. */
function sectionName(b: Block, t?: BlockType): string {
  return (b.props?.title as string) || (b.props?.headline as string) || t?.name || b.type || "Section";
}

function Sections({ doc, page, types, onChange }: { doc: SiteDoc; page: PageRef; types: BlockType[]; onChange: (d: SiteDoc) => void }) {
  const [picking, setPicking] = useState(false);
  const blocks = blocksOf(doc, page);
  const typeOf = (t?: string) => types.find((x) => x.type === t);
  const lockedHero = (i: number) => page === null && i === 0 && blocks[0]?.type === "hero";
  const addable = types.filter((t) => !(page === null && t.type === "hero") && canAdd(doc, page, t.type!, !!t.repeatable));
  const open = (id: string) => router.push({ pathname: "/(business)/site-section", params: { id } });

  return (
    <Section title="Sections">
      {blocks.length ? (
        <List>
          {blocks.map((b, i) => {
            const name = sectionName(b, typeOf(b.type));
            const hidden = b.enabled === false;
            return (
              <View key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: 2, minHeight: 56 }}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${name}`} testID={`section-${b.id}`} onPress={() => open(b.id!)}
                  style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12 }}>
                  <View style={{ flexShrink: 1, gap: 2 }}>
                    <T v="body" tone={hidden ? "ink3" : "ink"} lines={1} style={{ textDecorationLine: hidden ? "line-through" : "none" }}>{name}</T>
                    {name !== typeOf(b.type)?.name && <T v="caption" tone="ink3" lines={1}>{typeOf(b.type)?.name ?? b.type}</T>}
                  </View>
                  <ChevronRight size={16} color={colors.ink3} strokeWidth={1.6} />
                </Pressable>
                {!lockedHero(i) && (
                  <>
                    {i > (lockedHero(0) ? 1 : 0) && <IconButton icon={ArrowUp} label={`Move ${name} up`} onPress={() => onChange(moveBlock(doc, page, i, i - 1))} />}
                    {i < blocks.length - 1 && <IconButton icon={ArrowDown} label={`Move ${name} down`} onPress={() => onChange(moveBlock(doc, page, i, i + 1))} />}
                    <IconButton icon={hidden ? EyeOff : Eye} label={hidden ? `Show ${name}` : `Hide ${name}`}
                      onPress={() => onChange(updateBlock(doc, b.id!, (x) => ({ ...x, enabled: hidden })))} />
                  </>
                )}
              </View>
            );
          })}
        </List>
      ) : (
        <T v="small" tone="ink2">This page has no sections yet.</T>
      )}

      {picking ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <T v="bodyStrong">Add a section</T>
            <Pressable accessibilityRole="button" onPress={() => setPicking(false)} hitSlop={10}><T v="smallStrong">Cancel</T></Pressable>
          </View>
          {addable.length ? (
            <List>
              {addable.map((t) => (
                <Pressable key={t.type} accessibilityRole="button" testID={`add-${t.type}`} style={{ paddingVertical: 12, gap: 2 }}
                  onPress={() => {
                    const r = addBlock(doc, page, t.type!);
                    setPicking(false);
                    onChange(r.doc);
                    open(r.id);
                  }}>
                  <T v="bodyStrong">{t.name}</T>
                  {t.description && <T v="small" tone="ink2">{t.description}</T>}
                </Pressable>
              ))}
            </List>
          ) : (
            <T v="small" tone="ink2">This page has every section it can take.</T>
          )}
        </View>
      ) : (
        <Button kind="secondary" title="Add a section" icon={Plus} testID="add-section" onPress={() => setPicking(true)} />
      )}
    </Section>
  );
}
