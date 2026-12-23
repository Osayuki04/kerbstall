import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useSaveDraft, useSite, type Block, type SiteDoc } from "@/components/SiteDesign";
import { errorText } from "@/components/biz";
import { Async, Button, Field, Header, Screen, Segmented, T, colors } from "@/components/ui";
import { useBiz } from "@/lib/biz";
import type { Schemas } from "@/lib/api";

type Field = Schemas["SiteDocumentField"];

/** Edit one section of the site: its text, photo, layout or questions. Saves to the draft; publishing is on the Site tab. */
export default function SiteSection() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const site = useSite();
  return (
    <Async q={site}>
      {(s) => {
        const doc = (s.draft ?? {}) as SiteDoc;
        const block = doc.blocks?.find((b) => b.id === id);
        const type = s.blockTypes?.find((t) => t.type === block?.type);
        if (!block || !type) return <Screen><Header title="Section" /><T>This section has gone. Go back to your site.</T></Screen>;
        return <Editor doc={doc} block={block} name={type.name ?? ""} description={type.description} fields={type.fields ?? []} repeatable={!!type.repeatable} />;
      }}
    </Async>
  );
}

function Editor({ doc, block, name, description, fields, repeatable }: { doc: SiteDoc; block: Block; name: string; description?: string; fields: Field[]; repeatable: boolean }) {
  const { business } = useBiz();
  const save = useSaveDraft();
  const [props, setProps] = useState<Record<string, unknown>>(block.props ?? {});
  const photos = [business?.coverUrl, ...(business?.photos ?? [])].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
  const set = (k: string, v: unknown) => setProps((p) => {
    const next = { ...p };
    if (v === undefined || v === "") delete next[k];
    else next[k] = v;
    return next;
  });
  const write = (blocks: Block[]) => save.mutate({ ...doc, blocks }, { onSuccess: () => router.back() });
  const removable = repeatable || !["hero", "services", "drops", "shop"].includes(block.type ?? "");

  return (
    <Screen bottom={<Button testID="save-section" title="Save" loading={save.isPending} onPress={() => write((doc.blocks ?? []).map((b) => (b.id === block.id ? { ...b, props } : b)))} />}>
      <Header title={name} />
      {description && <T v="small" tone="ink2">{description}. Leave a field empty to use your business details.</T>}
      {fields.map((f) => {
        const value = props[f.key!];
        switch (f.kind) {
          case "text":
          case "longtext":
            return (
              <Field key={f.key} label={f.label} value={(value as string) ?? ""} onChangeText={(v) => set(f.key!, v)} maxLength={f.max}
                multiline={f.kind === "longtext"} placeholder="Uses your details" />
            );
          case "choice":
            return (
              <View key={f.key} style={{ gap: 8 }}>
                <T v="smallStrong">{f.label}</T>
                <Segmented options={(f.options ?? []).map((o) => ({ key: o, label: o[0]!.toUpperCase() + o.slice(1) }))} value={(value as string) ?? f.options?.[0] ?? ""} onChange={(k) => set(f.key!, k)} />
              </View>
            );
          case "image":
            return (
              <View key={f.key} style={{ gap: 8 }}>
                <T v="smallStrong">{f.label}</T>
                {photos.length ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    <Pressable accessibilityRole="radio" accessibilityState={{ checked: !value }} accessibilityLabel="Choose automatically" onPress={() => set(f.key!, undefined)}
                      style={{ width: 72, height: 72, borderRadius: 10, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: !value ? colors.ink : "transparent" }}>
                      <T v="smallStrong">Auto</T>
                    </Pressable>
                    {photos.slice(0, 11).map((src) => (
                      <Pressable key={src} accessibilityRole="radio" accessibilityState={{ checked: value === src }} accessibilityLabel="Use this photo" onPress={() => set(f.key!, src)}
                        style={{ width: 72, height: 72, borderRadius: 10, overflow: "hidden", borderWidth: 2, borderColor: value === src ? colors.ink : "transparent" }}>
                        <Image source={{ uri: src }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <T v="small" tone="ink2">Add photos under Details to choose one here.</T>
                )}
              </View>
            );
          case "faq": {
            const items = (Array.isArray(value) ? value : []) as { q?: string; a?: string }[];
            const put = (next: { q?: string; a?: string }[]) => set(f.key!, next.length ? next : undefined);
            return (
              <View key={f.key} style={{ gap: 14 }}>
                {items.map((it, k) => (
                  <View key={k} style={{ gap: 8, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: colors.line }}>
                    <Field label={`Question ${k + 1}`} value={it.q ?? ""} maxLength={160} onChangeText={(v) => put(items.map((x, j) => (j === k ? { ...x, q: v } : x)))} />
                    <Field label="Answer" value={it.a ?? ""} maxLength={1000} multiline onChangeText={(v) => put(items.map((x, j) => (j === k ? { ...x, a: v } : x)))} />
                    <Button small kind="ghost" title="Remove question" onPress={() => put(items.filter((_, j) => j !== k))} />
                  </View>
                ))}
                {items.length < (f.max ?? 12) && <Button small kind="secondary" title="Add a question" onPress={() => put([...items, { q: "", a: "" }])} />}
              </View>
            );
          }
          default:
            return null;
        }
      })}
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
      {removable && (
        <Button kind="danger" title={`Remove ${name}`} onPress={() => Alert.alert(`Remove ${name}?`, "You can add it again later.", [
          { text: "Keep", style: "cancel" },
          { text: "Remove", style: "destructive", onPress: () => write((doc.blocks ?? []).filter((b) => b.id !== block.id)) },
        ])} />
      )}
    </Screen>
  );
}
