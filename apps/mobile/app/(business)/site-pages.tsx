import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { ArrowDown, ArrowUp, ChevronRight, Home, Lock, Plus } from "lucide-react-native";
import { PAGE_PRESETS, addPage, movePage, type PresetKey } from "@plug/api-client";
import { errorText } from "@/components/biz";
import { useSaveDraft, useSite, type SiteDoc } from "@/components/SiteDesign";
import { Async, Button, Header, IconButton, List, Screen, Section, T, colors } from "@/components/ui";
import { useBiz } from "@/lib/biz";

/** Every page of the site: Home first, then the owner's own pages. Add, reorder and open them. */
export default function SitePages() {
  const site = useSite();
  const save = useSaveDraft();
  const { business } = useBiz();
  const [adding, setAdding] = useState(false);
  return (
    <Screen>
      <Header title="Pages" />
      <Async q={site}>
        {(s) => {
          const doc = (s.draft ?? {}) as SiteDoc;
          const pages = doc.pages ?? [];
          const limit = s.pageLimit ?? 2;
          const full = pages.length >= limit;
          const reserved = s.reservedSlugs ?? ["book", "drops", "shop"];
          const open = (page: string) => router.push({ pathname: "/(business)/site-page", params: { page } });
          return (
            <>
              <List>
                <PageRow title="Home" sub={`/ · ${doc.blocks?.length ?? 0} sections`} icon onPress={() => open("home")} />
                {pages.map((p, i) => (
                  <PageRow key={p.id} title={p.title || "Untitled"} sub={`/${p.slug} · ${p.blocks?.length ?? 0} sections${p.inNav === false ? " · not in menu" : ""}`}
                    onPress={() => open(p.id!)}
                    up={i > 0 ? () => save.mutate(movePage(doc, i, i - 1)) : undefined}
                    down={i < pages.length - 1 ? () => save.mutate(movePage(doc, i, i + 1)) : undefined} />
                ))}
              </List>

              {full ? (
                <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                  <Lock size={16} color={colors.ink2} strokeWidth={1.6} />
                  <T v="small" tone="ink2" style={{ flex: 1 }}>{s.pro ? `Sites can have ${limit} pages after Home.` : `Free sites have ${limit} pages after Home. Kerbstall Pro gives you more.`}</T>
                </View>
              ) : adding ? (
                <Section title="Add a page" action={<Pressable accessibilityRole="button" onPress={() => setAdding(false)}><T v="smallStrong">Cancel</T></Pressable>}>
                  <List>
                    {PAGE_PRESETS.map((p) => (
                      <Pressable key={p.key} accessibilityRole="button" testID={`preset-${p.key}`} style={{ paddingVertical: 14, gap: 2 }}
                        onPress={() => {
                          const r = addPage(doc, p.key as PresetKey, business?.type, reserved);
                          setAdding(false);
                          save.mutate(r.doc);
                          open(r.id);
                        }}>
                        <T v="bodyStrong">{p.title === "New page" ? "Blank page" : p.title}</T>
                        <T v="small" tone="ink2">{p.description}</T>
                      </Pressable>
                    ))}
                  </List>
                </Section>
              ) : (
                <Button kind="secondary" title="Add a page" icon={Plus} testID="add-page" onPress={() => setAdding(true)} />
              )}
              {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}

function PageRow({ title, sub, icon, onPress, up, down }: { title: string; sub: string; icon?: boolean; onPress: () => void; up?: () => void; down?: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 60 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={onPress} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 }}>
        {icon && <Home size={18} color={colors.ink} strokeWidth={1.75} />}
        <View style={{ flex: 1, gap: 2 }}>
          <T v="bodyStrong" lines={1}>{title}</T>
          <T v="small" tone="ink2" lines={1}>{sub}</T>
        </View>
        <ChevronRight size={16} color={colors.ink3} strokeWidth={1.6} />
      </Pressable>
      {up && <IconButton icon={ArrowUp} label={`Move ${title} up`} onPress={up} />}
      {down && <IconButton icon={ArrowDown} label={`Move ${title} down`} onPress={down} />}
    </View>
  );
}
