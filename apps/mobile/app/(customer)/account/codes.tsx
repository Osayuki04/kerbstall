import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Check, Tag } from "lucide-react-native";
import { ApiError } from "@plug/api-client";
import { Avatar, Header, List, ListSkeleton, Row, Screen, Section, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";

type Saved = Schemas["PromotionServiceSavedCodeView"];

/** C32 Offers and codes: add a code you were given, see codes you saved and live ones from places you follow. */
export default function Codes() {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [focus, setFocus] = useState(false);
  const [added, setAdded] = useState<Saved | null>(null);
  const saved = useQuery({ queryKey: ["saved-codes"], queryFn: () => unwrap(api.GET("/v1/me/saved-codes")) });
  const offers = useQuery({ queryKey: ["offers"], queryFn: () => unwrap(api.GET("/v1/me/offers")) });
  const add = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/me/saved-codes", { body: { code: code.trim() } as Schemas["PromotionsControllerSaveCode"] })),
    onSuccess: (s) => { setAdded(s); setCode(""); void qc.invalidateQueries({ queryKey: ["saved-codes"] }); },
    onError: () => setAdded(null),
  });
  const err = add.error instanceof ApiError ? add.error.message : add.isError ? "That did not work. Try again." : null;
  const use = (s: Saved) => s.businessSlug && router.push({ pathname: "/(customer)/business/[slug]", params: { slug: s.businessSlug } });
  const mine = saved.data ?? [];
  const fromFollowed = (offers.data ?? []).filter((o) => !mine.some((m) => m.code?.id === o.code?.id));

  return (
    <Screen refreshing={saved.isRefetching} onRefresh={() => { void saved.refetch(); void offers.refetch(); }}>
      <Header title="Offers and codes" />
      <View style={{ gap: 6 }}>
        <T v="small" tone="ink2">Enter a code</T>
        <View style={{ flexDirection: "row", alignItems: "center", height: 52, borderRadius: 12, borderWidth: focus ? 1.5 : 1, borderColor: err ? colors.danger : focus ? colors.accent : colors.line, backgroundColor: colors.white, paddingLeft: 16 }}>
          <TextInput
            testID="code"
            accessibilityLabel="Code"
            value={code}
            onChangeText={(v) => { setCode(v.toUpperCase().replace(/\s/g, "")); add.reset(); }}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={20}
            returnKeyType="done"
            onSubmitEditing={() => code.trim() && add.mutate()}
            style={{ flex: 1, height: 52, fontFamily: "Geist_500Medium", fontSize: 15, color: colors.ink }}
          />
          <Pressable accessibilityRole="button" disabled={!code.trim() || add.isPending} onPress={() => add.mutate()} style={{ paddingHorizontal: 16, height: 52, justifyContent: "center" }}>
            <T v="bodyStrong" tone={code.trim() ? "accent" : "ink3"}>{add.isPending ? "Checking" : "Apply"}</T>
          </Pressable>
        </View>
        {err && <T v="small" tone="danger" accessibilityRole="alert">{err}</T>}
      </View>
      {added && (
        <View accessibilityRole="alert" style={{ flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: colors.surface, borderRadius: 12, padding: 12 }}>
          <Check size={18} color={colors.accent} strokeWidth={2} />
          <T v="small" style={{ flex: 1, color: colors.ink }}>{added.code?.code} saved: {added.description} at {added.businessName}. It is applied at checkout.</T>
        </View>
      )}

      {saved.isLoading ? <ListSkeleton rows={2} /> : mine.length > 0 && (
        <Section title="Your codes">
          <List>{mine.map((s) => <CodeRow key={s.code?.id} s={s} onUse={() => use(s)} />)}</List>
        </Section>
      )}
      {fromFollowed.length > 0 && (
        <Section title="From businesses you follow">
          <List>{fromFollowed.map((s) => <CodeRow key={s.code?.id} s={s} onUse={() => use(s)} />)}</List>
        </Section>
      )}
      {!saved.isLoading && !offers.isLoading && !mine.length && !fromFollowed.length && (
        <View style={{ alignItems: "center", gap: 8, paddingTop: 24 }}>
          <Tag size={28} color={colors.ink3} strokeWidth={1.75} />
          <T tone="ink2" center>No codes yet. Follow businesses you like to see their offers here.</T>
        </View>
      )}
    </Screen>
  );
}

function CodeRow({ s, onUse }: { s: Saved; onUse: () => void }) {
  const ends = s.code?.endsAt ? ` · ends ${new Date(s.code.endsAt).toLocaleDateString("en-GB", { weekday: "long" })}` : "";
  return (
    <Row
      left={<Avatar name={s.businessName} size={44} />}
      title={`${s.code?.code} · ${s.description}`}
      sub={`${s.businessName}${ends}`}
      right={<T v="bodyStrong" tone="accent">Use</T>}
      onPress={onUse}
    />
  );
}
