import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Check } from "lucide-react-native";
import { errorText } from "./biz";
import { Badge, List, T, Toggle, colors } from "./ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

export type Site = Schemas["SiteServiceSiteView"];
export type Block = { id?: string; type?: string; enabled?: boolean; props?: Record<string, unknown> };
export type SiteDoc = { template?: string; brandColour?: string; blocks?: Block[] };

/** Small drawings of each template, so the cards show the look rather than describe it. */
const LOOK: Record<string, { bg: string; ink: string; bar: number; round: number }> = {
  studio: { bg: colors.surface, ink: colors.ink, bar: 6, round: 2 },
  editorial: { bg: "#FBFBF9", ink: colors.ink, bar: 12, round: 0 },
  evening: { bg: colors.inverse, ink: colors.white, bar: 6, round: 2 },
  market: { bg: colors.surface, ink: colors.ink, bar: 12, round: 6 },
};

export function useSite() {
  const { id, p } = useBiz();
  return useQuery({ queryKey: ["site", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/site", { params: p() })), enabled: !!id });
}

/** The older settings call: the site switch and "Powered by plug". */
export function useSaveSite() {
  const qc = useQueryClient();
  const { id, p } = useBiz();
  return useMutation({
    mutationFn: (body: Schemas["SiteServiceSiteUpdate"]) => unwrap(api.PATCH("/v1/business/{businessId}/site", { params: p(), body })),
    onSuccess: (s) => qc.setQueryData(["site", id], s),
  });
}

/** Saves the builder's draft. Nothing changes on the live site until publish. */
export function useSaveDraft() {
  const qc = useQueryClient();
  const { id, p } = useBiz();
  return useMutation({
    mutationFn: (doc: SiteDoc) => unwrap(api.PUT("/v1/business/{businessId}/site/draft", { params: p(), body: doc as Schemas["SiteDocumentDoc"] })),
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

/** Template cards, brand colour and the "Powered by Kerbstall" switch (B18, B43). */
export function SiteDesign({ site }: { site: Site }) {
  const save = useSaveSite();
  const draft = useSaveDraft();
  const action = useSiteAction();
  const doc = (site.draft ?? {}) as SiteDoc;
  const palette = Object.entries((site.palette ?? {}) as Record<string, string>);
  const error = save.error ?? draft.error ?? action.error;
  return (
    <View style={{ gap: 14 }}>
      <T v="smallStrong">Template</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }} accessibilityRole="radiogroup">
        {/* Starters (words and sections for one kind of business) are chosen on the web builder for now. */}
        {(site.templates ?? []).filter((t) => t.group !== "starter").map((t) => {
          const on = doc.template === t.key;
          const look = LOOK[t.key ?? ""] ?? LOOK.studio!;
          return (
            <Pressable key={t.key} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${t.name} template. ${t.description}`}
              onPress={() => !on && action.mutate({ kind: "template", template: t.key!, reset: false })}
              style={{ width: "48%", gap: 6, padding: 10, borderRadius: 12, borderWidth: on ? 2 : 1, borderColor: on ? colors.ink : colors.lineStrong }}>
              <View style={{ height: 52, borderRadius: 8, backgroundColor: look.bg, justifyContent: "flex-end", padding: 8, borderWidth: t.key === "editorial" ? 1 : 0, borderColor: colors.line }}>
                <View style={{ height: look.bar, width: "60%", borderRadius: look.round, backgroundColor: look.ink }} />
              </View>
              <T v="bodyStrong">{t.name}</T>
              <T v="caption" tone="ink2" lines={2}>{t.description}</T>
            </Pressable>
          );
        })}
      </View>
      <List>
        <View style={{ paddingVertical: 12, gap: 10 }}>
          <T v="bodyStrong">Colour</T>
          <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
            {palette.map(([name, hex]) => {
              const on = doc.brandColour?.toUpperCase() === hex.toUpperCase();
              return (
                <Pressable key={hex} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: on }} onPress={() => draft.mutate({ ...doc, brandColour: hex })}
                  style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: hex, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: on ? colors.white : "transparent" }}>
                  {on && <Check size={16} color={colors.white} strokeWidth={2.2} />}
                </Pressable>
              );
            })}
          </View>
        </View>
        <View>
          <Toggle label={'Show "Powered by Kerbstall"'} sub={site.pro ? undefined : "Removing it is part of Kerbstall Pro"} value={site.showPoweredBy !== false} disabled={!site.pro} onChange={(v) => save.mutate({ showPoweredBy: v })} />
          {!site.pro && <Pressable accessibilityRole="link" onPress={() => router.push("/(business)/plan")} style={{ paddingBottom: 10 }}><Badge label="Pro" kind="solid" /></Pressable>}
        </View>
      </List>
      {error && <T v="small" tone="danger" accessibilityRole="alert">{errorText(error)}</T>}
    </View>
  );
}
