import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Alert, Platform, View } from "react-native";
import { Image } from "expo-image";
import { Eye } from "lucide-react-native";
import { PALETTES, styleOf, type Block, type SiteDoc } from "@plug/api-client";
import { errorText } from "@/components/biz";
import { BrandColours, useSite, useSiteAction, useSitePreview, useTemplatePreviews, type Site } from "@/components/SiteDesign";
import { Async, Button, Header, Screen, Section, T, colors } from "@/components/ui";
import { useBiz } from "@/lib/biz";
import type { Schemas } from "@/lib/api";

type Preview = Schemas["SiteServiceTemplatePreview"];

/** Templates for this kind of business: pick the brand colour, look through ten whole sites, then use one and start editing. */
export default function SiteTemplates() {
  const site = useSite();
  return (
    <Screen>
      <Header title="Templates" />
      <Async q={site}>{(s) => <Templates site={s} />}</Async>
    </Screen>
  );
}

function Templates({ site }: { site: Site }) {
  const list = useTemplatePreviews();
  const action = useSiteAction();
  const preview = useSitePreview();
  const doc = (site.draft ?? {}) as SiteDoc;
  const kind = site.familyName ? `${site.familyName.toLowerCase()} businesses` : "your business";

  const open = (t: Preview) =>
    preview.mutate(t.key, {
      onSuccess: (p) => p.url && void WebBrowser.openBrowserAsync(p.url),
      onError: (e) => Alert.alert("Preview did not open", errorText(e)),
    });
  const apply = (t: Preview) =>
    action.mutate({ kind: "template", template: t.key!, reset: true }, {
      onSuccess: () => router.replace("/(business)/site-pages"),
      onError: (e) => Alert.alert("Template did not apply", errorText(e)),
    });
  const use = (t: Preview) => {
    const title = `Use ${t.name}?`;
    const message = "Your pages, sections and their words are replaced with this template. Your photos and brand colour stay. You can undo by discarding changes before you publish.";
    // The web build has no native alert with buttons: use the browser's own confirm.
    if (Platform.OS === "web") return void (globalThis.confirm?.(`${title}\n\n${message}`) && apply(t));
    Alert.alert(title, message, [{ text: "Cancel", style: "cancel" }, { text: "Use template", onPress: () => apply(t) }]);
  };

  return (
    <>
      <Section title="1. Your brand colour">
        <T v="small" tone="ink2">Pick it first. Every template uses it for buttons and highlights.</T>
        <BrandColours site={site} />
      </Section>

      <Section title={`2. Templates for ${kind}`}>
        <T v="small" tone="ink2">Each one is drawn with your photos and words. Preview shows the whole page in your browser. Using one replaces your pages and sections; your photos stay.</T>
        <Async q={list}>
          {(items) => (
            <View style={{ gap: 14 }}>
              {items.map((t) => (
                <View key={t.key} testID={`template-${t.key}`} style={{ borderRadius: 14, borderWidth: doc.template === t.key ? 2 : 1, borderColor: doc.template === t.key ? colors.ink : colors.lineStrong, overflow: "hidden" }}>
                  <Mini doc={(t.doc ?? {}) as SiteDoc} brand={doc.brandColour} fallback={site.headline} />
                  <View style={{ padding: 14, gap: 10 }}>
                    <View style={{ gap: 2 }}>
                      <T v="bodyStrong">{t.name}{doc.template === t.key ? " · in use" : ""}</T>
                      <T v="small" tone="ink2">{t.description}</T>
                    </View>
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      <Button small kind="secondary" icon={Eye} title="Preview" style={{ flex: 1 }} disabled={preview.isPending} onPress={() => open(t)} />
                      <Button small testID={`use-${t.key}`} title="Use this" style={{ flex: 1 }} loading={action.isPending && action.variables?.kind === "template" && action.variables.template === t.key}
                        disabled={action.isPending} onPress={() => use(t)} />
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}
        </Async>
      </Section>

      <Section title="3. Make it yours">
        <T v="small" tone="ink2">After you pick, change any words, swap photos, choose a design for each section, add buttons, and add or remove sections under Pages and sections.</T>
      </Section>
    </>
  );
}

/** A small drawing of the template's header, in its own colours, layout and type, with the business's own photo and headline. */
function Mini({ doc, brand, fallback }: { doc: SiteDoc; brand?: string | null; fallback?: string }) {
  const { business } = useBiz();
  const st = styleOf(doc);
  const pal = PALETTES[st.palette] ?? PALETTES.light!;
  const hero: Block | undefined = doc.blocks?.find((b) => b.type === "hero");
  const props = (hero?.props ?? {}) as Record<string, unknown>;
  const layout = (props.layout as string) ?? "split";
  const img = (props.imageUrl as string) || business?.coverUrl || business?.photos?.[0] || doc.media?.[0];
  const headline = (props.headline as string) || fallback || business?.name || "";
  const serif = st.font === "editorial" || st.font === "classic";
  const heavy = st.font === "bold";
  const radius = st.corners === "square" ? 0 : st.corners === "round" ? 999 : 6;
  const colour = brand ?? pal.ink;
  const btn = (light = false) => {
    const solid = st.buttons !== "outline" && st.buttons !== "underline";
    return (
      <View style={{ alignSelf: layout === "centered" ? "center" : "flex-start", height: 18, paddingHorizontal: 10, justifyContent: "center", borderRadius: st.buttons === "pill" ? 999 : Math.min(radius, 6),
        backgroundColor: solid ? (light ? "#FFFFFF" : colour) : "transparent", borderWidth: st.buttons === "outline" ? 1 : 0, borderBottomWidth: st.buttons === "underline" ? 1 : st.buttons === "outline" ? 1 : 0, borderColor: light ? "#FFFFFF" : colour }}>
        <T v="caption" style={{ fontSize: 9, fontWeight: "600", color: solid ? (light ? "#0B0B0B" : colors.white) : light ? "#FFFFFF" : colour }}>{(props.buttonLabel as string) || "Book now"}</T>
      </View>
    );
  };
  const title = (light = false, size = 17) => (
    <T lines={3} style={{ fontSize: size, lineHeight: size * 1.1, color: light ? "#FFFFFF" : pal.ink, fontWeight: heavy ? "800" : serif ? "400" : "600", fontFamily: serif ? "serif" : undefined, textAlign: layout === "centered" ? "center" : "left" }}>
      {headline}
    </T>
  );
  const photo = (style: object) => (img ? <Image source={{ uri: img }} style={style} contentFit="cover" /> : <View style={[style, { backgroundColor: colors.surface }]} />);

  const H = 170;
  if (layout === "full") {
    return (
      <View style={{ height: H, backgroundColor: "#111" }}>
        {photo({ position: "absolute", inset: 0, width: "100%", height: "100%" })}
        <View style={{ position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.38)" }} />
        <View style={{ flex: 1, justifyContent: "flex-end", padding: 14, gap: 8 }}>{title(true, 19)}{btn(true)}</View>
      </View>
    );
  }
  if (layout === "banner") {
    return (
      <View style={{ height: H, backgroundColor: pal.bg }}>
        {photo({ width: "100%", height: 92 })}
        <View style={{ flexDirection: "row", gap: 10, padding: 12, alignItems: "flex-end" }}>
          <View style={{ flex: 1.3 }}>{title(false, 16)}</View>
          <View style={{ flex: 1 }}>{btn()}</View>
        </View>
      </View>
    );
  }
  if (layout === "centered") {
    return (
      <View style={{ height: H, backgroundColor: pal.bg, alignItems: "center", justifyContent: "center", gap: 8, padding: 14 }}>
        {photo({ width: 52, height: 52, borderRadius: 26 })}
        {title(false, 16)}
        {btn()}
      </View>
    );
  }
  if (layout === "minimal") {
    return (
      <View style={{ height: H, backgroundColor: pal.bg, padding: 14, gap: 8 }}>
        {title(false, 20)}
        {btn()}
        {photo({ flex: 1, borderRadius: Math.min(radius, 8) })}
      </View>
    );
  }
  return (
    <View style={{ height: H, backgroundColor: pal.bg, flexDirection: "row", gap: 12, padding: 14, alignItems: "center" }}>
      <View style={{ flex: 1, gap: 8 }}>{title()}{btn()}</View>
      {photo({ width: "44%", height: "100%", borderRadius: Math.min(radius, 10) })}
    </View>
  );
}
