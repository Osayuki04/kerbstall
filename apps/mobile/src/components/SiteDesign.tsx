import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Check } from "lucide-react-native";
import { errorText } from "./biz";
import { Badge, List, Photo, T, Toggle, colors } from "./ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Site = Schemas["SiteServiceSiteView"];

const LOOK: Record<string, { bg: string; ink: string }> = {
  studio: { bg: colors.white, ink: colors.ink },
  evening: { bg: colors.inverse, ink: colors.white },
  market: { bg: colors.surface, ink: colors.ink },
};

export function useSite() {
  const { id, p } = useBiz();
  return useQuery({ queryKey: ["site", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/site", { params: p() })), enabled: !!id });
}

export function useSaveSite() {
  const qc = useQueryClient();
  const { id, p } = useBiz();
  return useMutation({
    mutationFn: (body: Schemas["SiteServiceSiteUpdate"]) => unwrap(api.PATCH("/v1/business/{businessId}/site", { params: p(), body })),
    onSuccess: (s) => qc.setQueryData(["site", id], s),
  });
}

/** Theme cards, brand colour and the "Powered by plug" switch (B18, B43). */
export function SiteDesign({ site }: { site: Site }) {
  const { business } = useBiz();
  const save = useSaveSite();
  const palette = Object.entries((site.palette ?? {}) as Record<string, string>);
  return (
    <View style={{ gap: 14 }}>
      <T v="small" tone="ink2">Theme</T>
      <View style={{ flexDirection: "row", gap: 10 }} accessibilityRole="radiogroup">
        {(site.themes ?? []).map((t) => {
          const on = site.theme === t.key;
          const look = LOOK[t.key ?? ""] ?? LOOK.studio!;
          return (
            <Pressable key={t.key} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${t.name} theme`} onPress={() => save.mutate({ theme: t.key })} style={{ flex: 1, gap: 6 }}>
              <View style={{ borderRadius: 12, overflow: "hidden", borderWidth: on ? 2 : 1, borderColor: on ? colors.accent : colors.line, backgroundColor: look.bg }}>
                <Photo uri={business?.coverUrl ?? business?.photos?.[0]} height={64} />
                <View style={{ padding: 8, gap: 5 }}>
                  <View style={{ height: 5, width: "70%", borderRadius: 3, backgroundColor: look.ink, opacity: 0.85 }} />
                  <View style={{ height: 4, width: "50%", borderRadius: 2, backgroundColor: look.ink, opacity: 0.3 }} />
                  <View style={{ height: 14, borderRadius: 4, backgroundColor: site.brandColour ?? colors.accent }} />
                </View>
              </View>
              <T v="small" tone={on ? "ink" : "ink2"}>{t.name}</T>
            </Pressable>
          );
        })}
      </View>
      <List>
        <View style={{ paddingVertical: 12, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">Brand colour</T>
              <T v="small" tone="ink2">{site.brandColourName}</T>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
            {palette.map(([name, hex]) => (
              <Pressable key={hex} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: site.brandColour === hex }} onPress={() => save.mutate({ brandColour: hex })}
                style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: hex, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: site.brandColour === hex ? colors.ink : "transparent" }}>
                {site.brandColour === hex && <Check size={16} color={colors.white} strokeWidth={2} />}
              </Pressable>
            ))}
          </View>
        </View>
        <View>
          <Toggle label={'Show "Powered by plug"'} sub={site.pro ? undefined : "Removing it is part of Plug Pro"} value={site.showPoweredBy !== false} disabled={!site.pro} onChange={(v) => save.mutate({ showPoweredBy: v })} />
          {!site.pro && <Pressable accessibilityRole="link" onPress={() => router.push("/(business)/plan")} style={{ paddingBottom: 10 }}><Badge label="Pro" kind="solid" /></Pressable>}
        </View>
      </List>
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
    </View>
  );
}
