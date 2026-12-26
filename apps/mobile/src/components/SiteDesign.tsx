import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Alert, Platform, Pressable, View } from "react-native";
import { Check } from "lucide-react-native";
import { BUTTON_STYLES, FONT_LABELS, PALETTES, addMedia, styleOf, type SiteDoc, type SiteStyle } from "@plug/api-client";
import { errorText } from "./biz";
import { Badge, List, Section, Segmented, T, Toggle, colors } from "./ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { pickAndUpload } from "@/lib/upload";

export type { Block, SiteDoc, SitePage, SiteStyle } from "@plug/api-client";
export type Site = Schemas["SiteServiceSiteView"];
export type BlockType = Schemas["SiteDocumentBlockType"];
export type SiteMessage = Schemas["SiteMessageServiceMessageView"];

export function useSite() {
  const { id, p } = useBiz();
  return useQuery({ queryKey: ["site", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/site", { params: p() })), enabled: !!id });
}

/** The draft as it stands, including edits still on their way to the server. */
export function useDoc(): SiteDoc {
  return (useSite().data?.draft ?? {}) as SiteDoc;
}

/** The older settings call: the site switch and "Powered by Kerbstall". */
export function useSaveSite() {
  const qc = useQueryClient();
  const { id, p } = useBiz();
  return useMutation({
    mutationFn: (body: Schemas["SiteServiceSiteUpdate"]) => unwrap(api.PATCH("/v1/business/{businessId}/site", { params: p(), body })),
    onSuccess: (s) => qc.setQueryData(["site", id], s),
  });
}

/**
 * Saves the builder's draft. Nothing changes on the live site until publish.
 * The cache takes the new draft at once, so a second tap builds on the first even before the server answers.
 */
export function useSaveDraft() {
  const qc = useQueryClient();
  const { id, p } = useBiz();
  return useMutation({
    mutationFn: (doc: SiteDoc) => unwrap(api.PUT("/v1/business/{businessId}/site/draft", { params: p(), body: doc as Schemas["SiteDocumentDoc"] })),
    onMutate: (doc) => {
      const before = qc.getQueryData<Site>(["site", id]);
      if (before) qc.setQueryData<Site>(["site", id], { ...before, draft: doc as Schemas["SiteDocumentDoc"], unpublishedChanges: true });
      return { before };
    },
    onError: (_e, _doc, ctx) => {
      if (ctx?.before) qc.setQueryData(["site", id], ctx.before);
    },
    onSuccess: (s) => qc.setQueryData(["site", id], s),
  });
}

export function useSiteAction() {
  const qc = useQueryClient();
  const { id, p } = useBiz();
  return useMutation({
    mutationFn: (a: { kind: "publish" | "discard" } | { kind: "template"; template: string; reset: boolean }) =>
      a.kind === "template"
        ? unwrap(api.POST("/v1/business/{businessId}/site/template", { params: p(), body: { template: a.template, reset: a.reset } }))
        : a.kind === "publish"
          ? unwrap(api.POST("/v1/business/{businessId}/site/publish", { params: p() }))
          : unwrap(api.POST("/v1/business/{businessId}/site/discard", { params: p() })),
    onSuccess: (s) => qc.setQueryData(["site", id], s),
  });
}

/** A private link to the draft, for 30 minutes, so the owner sees their changes on the real site before publishing. */
export function useSitePreview() {
  const { p } = useBiz();
  return useMutation({
    mutationFn: (template?: string) =>
      unwrap(api.POST("/v1/business/{businessId}/site/preview", { params: { ...p(), query: template ? { template } : undefined } })),
  });
}

/** The ten templates for this kind of business, each filled with the business's own photos, services and words. */
export function useTemplatePreviews() {
  const { id, p } = useBiz();
  return useQuery({
    queryKey: ["site-templates", id],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/site/templates", { params: p() })),
    enabled: !!id,
    staleTime: 5 * 60_000,
  });
}

/** The brand colour swatches. Every template and section uses the colour picked here. */
export function BrandColours({ site }: { site: Site }) {
  const draft = useSaveDraft();
  const doc = (site.draft ?? {}) as SiteDoc;
  const palette = Object.entries((site.palette ?? {}) as Record<string, string>);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }} accessibilityRole="radiogroup">
        {palette.map(([name, hex]) => {
          const on = doc.brandColour?.toUpperCase() === hex.toUpperCase();
          return (
            <Pressable key={hex} testID={`brand-${name}`} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: on }} onPress={() => draft.mutate({ ...doc, brandColour: hex })}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: hex, alignItems: "center", justifyContent: "center", borderWidth: on ? 3 : 0, borderColor: colors.ink }}>
              {on && <Check size={16} color={colors.white} strokeWidth={2.2} />}
            </Pressable>
          );
        })}
      </View>
      {!site.pro && <T v="caption" tone="ink2">Any colour with Pro</T>}
      {draft.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(draft.error)}</T>}
    </View>
  );
}

/** A small "Book now" drawn in each button style, so the choice shows rather than tells. */
function ButtonSample({ kind, colour }: { kind: string; colour: string }) {
  const base = { height: 30, paddingHorizontal: 12, alignItems: "center" as const, justifyContent: "center" as const, borderRadius: 6 };
  const box =
    kind === "outline" ? { ...base, borderWidth: 1.5, borderColor: colour }
    : kind === "soft" ? { ...base, backgroundColor: colour + "26" }
    : kind === "pill" ? { ...base, borderRadius: 999, backgroundColor: colour }
    : kind === "underline" ? { ...base, paddingHorizontal: 2, borderBottomWidth: 1.5, borderColor: colour, borderRadius: 0 }
    : { ...base, backgroundColor: colour };
  const ink = kind === "solid" || kind === "pill" ? colors.white : colour;
  return <View style={box}><T v="caption" style={{ color: ink, fontWeight: "600" }}>Book now</T></View>;
}

/** Messages and sign-ups sent from the site's forms. */
export function useSiteMessages() {
  const { id, p } = useBiz();
  return useQuery({
    queryKey: ["site-messages", id],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/site/messages", { params: p() })),
    enabled: !!id,
    refetchOnMount: "always",
  });
}

export function useSiteMessageAction() {
  const qc = useQueryClient();
  const { id, p } = useBiz();
  return useMutation({
    mutationFn: (a: { kind: "read"; id: string; read: boolean } | { kind: "delete"; id: string }) =>
      a.kind === "read"
        ? unwrap(api.POST("/v1/business/{businessId}/site/messages/{id}/read", { params: { path: { ...p().path, id: a.id }, query: { read: a.read } } }))
        : unwrap(api.DELETE("/v1/business/{businessId}/site/messages/{id}", { params: { path: { ...p().path, id: a.id } } })),
    onSettled: () => qc.invalidateQueries({ queryKey: ["site-messages", id] }),
  });
}

/** Photos for the site: the site's own library first, then the business's photos. */
export function sitePhotos(doc: SiteDoc, business?: { coverUrl?: string | null; photos?: string[] | null }) {
  return [...(doc.media ?? []), business?.coverUrl, ...(business?.photos ?? [])].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
}

/** Uploads one photo from the phone into the site's library. Returns its address, or null when they backed out. */
export function useUploadSitePhoto() {
  const qc = useQueryClient();
  const { id } = useBiz();
  const save = useSaveDraft();
  return useMutation({
    mutationFn: async (opts: { camera?: boolean } = {}) => {
      const up = await pickAndUpload("site_photo", opts);
      if (!up) return null;
      const doc = (qc.getQueryData<Site>(["site", id])?.draft ?? {}) as SiteDoc;
      await save.mutateAsync(addMedia(doc, [up.url]));
      return up.url;
    },
  });
}

/** Asks camera or library, then uploads. */
export function choosePhotoSource(run: (camera: boolean) => void) {
  // The web has no camera choice and no native alert: go straight to choosing a file.
  if (Platform.OS === "web") return run(false);
  Alert.alert("Add a photo", undefined, [
    { text: "Take a photo", onPress: () => run(true) },
    { text: "Choose from library", onPress: () => run(false) },
    { text: "Cancel", style: "cancel" },
  ]);
}

/** Small drawings of each template from its own style, so the cards show the look rather than describe it. */
function Swatch({ t }: { t: Schemas["SiteDocumentTemplate"] }) {
  const st = { ...styleOf({ template: t.key }), ...(t.style ?? {}) } as Required<SiteStyle>;
  const pal = PALETTES[st.palette] ?? PALETTES.light!;
  const radius = st.corners === "square" ? 1 : st.corners === "round" ? 999 : 4;
  return (
    <View style={{ height: 56, borderRadius: 8, backgroundColor: pal.bg, padding: 8, justifyContent: "space-between", borderWidth: 1, borderColor: colors.line }}>
      <View style={{ height: 6, width: "60%", borderRadius: 2, backgroundColor: pal.ink, opacity: 0.85 }} />
      <View style={{ height: 12, width: 38, borderRadius: radius, ...(st.buttons === "outline" ? { borderWidth: 1.5, borderColor: pal.ink } : { backgroundColor: pal.ink }) }} />
    </View>
  );
}

function TemplateGrid({ items, current, busy, onPick }: { items: Schemas["SiteDocumentTemplate"][]; current?: string; busy: boolean; onPick: (t: Schemas["SiteDocumentTemplate"]) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }} accessibilityRole="radiogroup">
      {items.map((t) => {
        const on = current === t.key;
        return (
          <Pressable key={t.key} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: busy }} accessibilityLabel={`${t.name}. ${t.description}`}
            disabled={busy} onPress={() => onPick(t)}
            style={{ width: "48%", gap: 6, padding: 10, borderRadius: 12, borderWidth: on ? 2 : 1, borderColor: on ? colors.ink : colors.lineStrong }}>
            <Swatch t={t} />
            <T v="bodyStrong">{t.name}</T>
            <T v="caption" tone="ink2" lines={3}>{t.description}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The whole site's look: brand colour first, then style presets, buttons, font, background, corners and the "Powered by" line. */
export function SiteDesign({ site }: { site: Site }) {
  const save = useSaveSite();
  const draft = useSaveDraft();
  const action = useSiteAction();
  const doc = (site.draft ?? {}) as SiteDoc;
  const look = styleOf(doc);
  const opts = (site.styleOptions ?? {}) as Record<string, string[]>;
  const setStyle = (key: keyof SiteStyle, v: string) => draft.mutate({ ...doc, style: { ...look, [key]: v } });
  const looks = (site.templates ?? []).filter((t) => t.group !== "starter" && t.group !== "template");
  const error = save.error ?? draft.error ?? action.error;
  const brand = doc.brandColour ?? colors.ink;

  return (
    <View style={{ gap: 22 }}>
      <Section title="Brand colour">
        <T v="small" tone="ink2">Buttons, highlights and coloured sections use it.</T>
        <BrandColours site={site} />
      </Section>

      <Section title="Style presets">
        <T v="small" tone="ink2">Changes the font, background, corners and buttons in one go. Your pages and words stay. For a whole new site, see Templates.</T>
        <TemplateGrid items={looks} current={doc.template} busy={action.isPending}
          onPick={(t) => doc.template !== t.key && action.mutate({ kind: "template", template: t.key!, reset: false })} />
      </Section>

      <Section title="Buttons">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityRole="radiogroup">
          {(opts.buttons ?? Object.keys(BUTTON_STYLES)).map((k) => {
            const on = look.buttons === k;
            return (
              <Pressable key={k} testID={`buttons-${k}`} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={BUTTON_STYLES[k] ?? cap(k)} onPress={() => setStyle("buttons", k)}
                style={{ width: "31%", paddingVertical: 12, alignItems: "center", gap: 8, borderRadius: 10, borderWidth: on ? 2 : 1, borderColor: on ? colors.ink : colors.lineStrong }}>
                <ButtonSample kind={k} colour={brand} />
                <T v="caption">{BUTTON_STYLES[k] ?? cap(k)}</T>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Section title="Font">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityRole="radiogroup">
          {(opts.font ?? Object.keys(FONT_LABELS)).map((k) => {
            const on = look.font === k;
            return (
              <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setStyle("font", k)}
                style={{ width: "31%", paddingVertical: 12, alignItems: "center", gap: 2, borderRadius: 10, borderWidth: on ? 2 : 1, borderColor: on ? colors.ink : colors.lineStrong }}>
                <T v="title" style={k === "editorial" || k === "classic" ? { fontFamily: "serif" } : undefined}>Aa</T>
                <T v="caption">{FONT_LABELS[k] ?? cap(k)}</T>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Section title="Background">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityRole="radiogroup">
          {(opts.palette ?? Object.keys(PALETTES)).map((k) => {
            const on = look.palette === k;
            const pal = PALETTES[k];
            return (
              <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={pal?.name ?? cap(k)} onPress={() => setStyle("palette", k)} style={{ alignItems: "center", gap: 4 }}>
                <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: pal?.bg, alignItems: "center", justifyContent: "center", borderWidth: on ? 2 : 1, borderColor: on ? colors.ink : colors.lineStrong }}>
                  <T v="bodyStrong" style={{ color: pal?.ink }}>Aa</T>
                </View>
                <T v="caption" tone="ink2">{pal?.name ?? cap(k)}</T>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <View style={{ gap: 8 }}>
        <T v="smallStrong">Corners</T>
        <Segmented options={(opts.corners ?? ["square", "soft", "round"]).map((k) => ({ key: k, label: ({ square: "Sharp", soft: "Soft", round: "Round" } as Record<string, string>)[k] ?? cap(k) }))}
          value={look.corners} onChange={(k) => setStyle("corners", k)} />
      </View>
      <List>
        <View>
          <Toggle label={'Show "Powered by Kerbstall"'} sub={site.pro ? undefined : "Removing it is part of Kerbstall Pro"} value={site.showPoweredBy !== false} disabled={!site.pro} onChange={(v) => save.mutate({ showPoweredBy: v })} />
          {!site.pro && <Pressable accessibilityRole="link" onPress={() => router.push("/(business)/plan")} style={{ paddingBottom: 10 }}><Badge label="Pro" kind="solid" /></Pressable>}
        </View>
      </List>
      {error && <T v="small" tone="danger" accessibilityRole="alert">{errorText(error)}</T>}
    </View>
  );
}
