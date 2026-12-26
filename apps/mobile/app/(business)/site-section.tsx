import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { ArrowUp, Copy, Eye, EyeOff, ImagePlus, Plus, Trash2 } from "lucide-react-native";
import { duplicateBlock, findBlock, removeBlock, updateBlock, videoEmbed, type Block } from "@plug/api-client";
import { errorText } from "@/components/biz";
import { choosePhotoSource, sitePhotos, useSaveDraft, useSite, useUploadSitePhoto, type BlockType, type Site, type SiteDoc } from "@/components/SiteDesign";
import { Async, Button, Field, Header, Screen, Section, Segmented, T, colors } from "@/components/ui";
import { useBiz } from "@/lib/biz";
import type { Schemas } from "@/lib/api";

type FieldDef = Schemas["SiteDocumentField"];
type Props = Record<string, unknown>;
type Style = Record<string, unknown>;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const BG_NAMES: Record<string, string> = { default: "None", muted: "Soft", brand: "Brand", dark: "Dark", image: "Photo" };
const ALIGN_NAMES: Record<string, string> = { left: "Left", center: "Centre" };

/** Edit one section on any page: its words, photos, links and look. Changes save to the draft as you go. */
export default function SiteSection() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const site = useSite();
  return (
    <Async q={site}>
      {(s) => {
        const doc = (s.draft ?? {}) as SiteDoc;
        const at = findBlock(doc, id);
        const type = s.blockTypes?.find((t) => t.type === at?.block.type);
        if (!at || !type) return <Screen><Header title="Section" /><T>This section has gone. Go back to your site.</T></Screen>;
        return <Editor key={id} site={s} doc={doc} block={at.block} type={type} removable={!(at.page === null && at.block.type === "hero")} />;
      }}
    </Async>
  );
}

function Editor({ site, doc, block, type, removable }: { site: Site; doc: SiteDoc; block: Block; type: BlockType; removable: boolean }) {
  const { id: businessId, business } = useBiz();
  const qc = useQueryClient();
  const save = useSaveDraft();
  const upload = useUploadSitePhoto();
  const id = block.id!;
  const [props, setProps] = useState<Props>(block.props ?? {});
  const [style, setStyle] = useState<Style>(block.style ?? {});
  const pending = useRef<{ props: Props; style: Style } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Writes this section into the newest draft in the cache, so uploads and other edits are never overwritten. */
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    const latest = (qc.getQueryData<Site>(["site", businessId])?.draft ?? doc) as SiteDoc;
    const clean = Object.keys(next.style).length ? next.style : null;
    save.mutate(updateBlock(latest, id, (b) => ({ ...b, props: next.props, style: clean })));
  };
  const queue = (p: Props, st: Style) => {
    pending.current = { props: p, style: st };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  };
  // Leaving the screen saves what is waiting.
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const setProp = (k: string, v: unknown) => {
    const next = { ...props };
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) delete next[k];
    else next[k] = v;
    setProps(next);
    queue(next, style);
  };
  const setStyleKey = (k: string, v: string | undefined) => {
    const next = { ...style };
    if (!v || (k === "background" && v === "default") || (k === "spacing" && v === "normal") || (k === "align" && v === "left")) delete next[k];
    else next[k] = v;
    if (k === "background" && v !== "image") delete next.backgroundImage;
    setStyle(next);
    queue(props, next);
  };

  /** The draft with this screen's edits in it, for actions that change more than this section. */
  const current = (): SiteDoc => {
    flush();
    return (qc.getQueryData<Site>(["site", businessId])?.draft ?? doc) as SiteDoc;
  };

  const photos = sitePhotos(doc, business);
  const opts = (site.blockStyleOptions ?? {}) as Record<string, string[]>;
  const bg = (style.background as string) ?? "default";
  const hidden = block.enabled === false;
  const uploadTo = (apply: (url: string) => void) =>
    choosePhotoSource((camera) => upload.mutate({ camera }, { onSuccess: (url) => url && apply(url), onError: (e) => Alert.alert("Photo did not upload", errorText(e)) }));

  return (
    <Screen bottom={<Button testID="section-done" title={save.isPending ? "Saving…" : "Done"} onPress={() => { flush(); router.back(); }} />}>
      <Header title={type.name ?? "Section"} />
      {type.description && <T v="small" tone="ink2">{type.description}. Leave a field empty to use your business details.</T>}

      <Section title="Content">
        {type.fields?.length ? type.fields.map((f) => (
          <FieldEditor key={f.key} field={f} value={props[f.key!]} photos={photos} uploading={upload.isPending}
            onChange={(v) => setProp(f.key!, v)} onUpload={() => uploadTo((url) => setProp(f.key!, url))} />
        )) : <T v="small" tone="ink2">This section fills itself from your details.</T>}
      </Section>

      <Section title="Style">
        <Choice label="Background" options={opts.background ?? Object.keys(BG_NAMES)} names={BG_NAMES} value={bg} onChange={(v) => setStyleKey("background", v)} />
        {bg === "image" && (
          <PhotoPicker value={style.backgroundImage as string | undefined} photos={photos} auto={false} uploading={upload.isPending}
            onPick={(u) => setStyleKey("backgroundImage", u)} onUpload={() => uploadTo((url) => setStyleKey("backgroundImage", url))} />
        )}
        <Choice label="Space around" options={opts.spacing ?? ["compact", "normal", "roomy"]} value={(style.spacing as string) ?? "normal"} onChange={(v) => setStyleKey("spacing", v)} />
        <Choice label="Text" options={opts.align ?? ["left", "center"]} names={ALIGN_NAMES} value={(style.align as string) ?? "left"} onChange={(v) => setStyleKey("align", v)} />
      </Section>

      <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
        {block.type !== "hero" && (
          <Button small kind="secondary" icon={hidden ? Eye : EyeOff} title={hidden ? "Show" : "Hide"}
            onPress={() => save.mutate(updateBlock(current(), id, (b) => ({ ...b, enabled: hidden })))} />
        )}
        {type.repeatable && (
          <Button small kind="secondary" icon={Copy} title="Duplicate" onPress={() => {
            const r = duplicateBlock(current(), id);
            if (r) { save.mutate(r.doc); router.replace({ pathname: "/(business)/site-section", params: { id: r.id } }); }
          }} />
        )}
        {removable && (
          <Button small kind="danger" icon={Trash2} title="Delete" onPress={() => Alert.alert(`Delete ${type.name}?`, "You can add it again later.", [
            { text: "Keep", style: "cancel" },
            { text: "Delete", style: "destructive", onPress: () => { pending.current = null; save.mutate(removeBlock(current(), id)); router.back(); } },
          ])} />
        )}
      </View>
      {hidden && <T v="small" tone="ink2">Hidden: this section is not on your site.</T>}
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
    </Screen>
  );
}

function Choice({ label, options, names, value, onChange }: { label: string; options: string[]; names?: Record<string, string>; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <T v="smallStrong">{label}</T>
      <Segmented options={options.map((o) => ({ key: o, label: names?.[o] ?? cap(o) }))} value={value} onChange={onChange} />
    </View>
  );
}

function FieldEditor({ field: f, value, photos, uploading, onChange, onUpload }: {
  field: FieldDef; value: unknown; photos: string[]; uploading: boolean; onChange: (v: unknown) => void; onUpload: () => void;
}) {
  switch (f.kind) {
    case "text":
    case "longtext": {
      const v = (value as string) ?? "";
      return (
        <Field label={f.label} value={v} onChangeText={onChange} maxLength={f.max} multiline={f.kind === "longtext"} placeholder="Uses your details"
          hint={f.max && v.length > f.max * 0.8 ? `${v.length}/${f.max}` : undefined} />
      );
    }
    case "choice":
      return <Choice label={f.label ?? ""} options={f.options ?? []} value={(value as string) ?? f.options?.[0] ?? ""} onChange={onChange} />;
    case "image":
      return (
        <View style={{ gap: 8 }}>
          <T v="smallStrong">{f.label}</T>
          <PhotoPicker value={value as string | undefined} photos={photos} auto={f.key !== "before" && f.key !== "after"} uploading={uploading} onPick={onChange} onUpload={onUpload} />
        </View>
      );
    case "faq": {
      const items = (Array.isArray(value) ? value : []) as { q?: string; a?: string }[];
      const put = (next: { q?: string; a?: string }[]) => onChange(next.length ? next : undefined);
      return (
        <View style={{ gap: 14 }}>
          {items.map((it, k) => (
            <View key={k} style={{ gap: 8, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <Field label={`Question ${k + 1}`} value={it.q ?? ""} maxLength={160} onChangeText={(v) => put(items.map((x, j) => (j === k ? { ...x, q: v } : x)))} />
              <Field label="Answer" value={it.a ?? ""} maxLength={1000} multiline onChangeText={(v) => put(items.map((x, j) => (j === k ? { ...x, a: v } : x)))} />
              <Button small kind="ghost" title="Remove question" onPress={() => put(items.filter((_, j) => j !== k))} />
            </View>
          ))}
          {items.length < (f.max ?? 12) && <Button small kind="secondary" icon={Plus} title="Add a question" onPress={() => put([...items, { q: "", a: "" }])} />}
        </View>
      );
    }
    case "links":
    case "prices": {
      const links = f.kind === "links";
      type Item = Record<string, string | undefined>;
      const items = (Array.isArray(value) ? value : []) as Item[];
      const put = (next: Item[]) => onChange(next.length ? next : undefined);
      const set = (k: number, key: string, v: string) => put(items.map((x, j) => (j === k ? { ...x, [key]: v } : x)));
      return (
        <View style={{ gap: 14 }}>
          <T v="smallStrong">{f.label}</T>
          {items.map((it, k) => (
            <View key={k} style={{ gap: 8, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              {links ? (
                <>
                  <Field label={`Link ${k + 1}`} placeholder="Name, like Instagram" maxLength={60} value={it.label ?? ""} onChangeText={(v) => set(k, "label", v)} />
                  <Field placeholder="instagram.com/yourname" maxLength={300} keyboardType="url" autoCapitalize="none" autoCorrect={false} value={it.url ?? ""} onChangeText={(v) => set(k, "url", v)}
                    hint={it.url?.trim() && !looksLikeAddress(it.url) ? "Finish the address, like instagram.com/yourname" : undefined} />
                </>
              ) : (
                <>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <View style={{ flex: 2 }}><Field label={`Price ${k + 1}`} placeholder="What it is" maxLength={60} value={it.name ?? ""} onChangeText={(v) => set(k, "name", v)} /></View>
                    <View style={{ flex: 1 }}><Field label="Price" placeholder="£20" maxLength={20} value={it.price ?? ""} onChangeText={(v) => set(k, "price", v)} /></View>
                  </View>
                  <Field placeholder="A note, if it helps" maxLength={160} value={it.note ?? ""} onChangeText={(v) => set(k, "note", v)} />
                </>
              )}
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button small kind="ghost" title="Remove" onPress={() => put(items.filter((_, j) => j !== k))} />
                {k > 0 && <Button small kind="ghost" icon={ArrowUp} title="Move up" onPress={() => { const n = [...items]; [n[k - 1], n[k]] = [n[k]!, n[k - 1]!]; put(n); }} />}
              </View>
            </View>
          ))}
          {items.length < (f.max ?? 12) && (
            <Button small kind="secondary" icon={Plus} title={`Add a ${links ? "link" : "price"}`} onPress={() => put([...items, links ? { label: "", url: "" } : { name: "", price: "" }])} />
          )}
        </View>
      );
    }
    case "video":
      return <VideoField label={f.label ?? "Video"} max={f.max} value={(value as string) ?? ""} onChange={onChange} />;
    case "datetime":
      return <DateTimeField label={f.label ?? "Date and time"} value={value as string | undefined} onChange={onChange} />;
    default:
      return null;
  }
}

/** A video link saves only once it is one the site can play, so a half-pasted link never fails to save. */
function VideoField({ label, max, value, onChange }: { label: string; max?: number; value: string; onChange: (v: unknown) => void }) {
  const [text, setText] = useState(value);
  const ok = !text.trim() || !!videoEmbed(text.trim());
  return (
    <Field label={label} value={text} maxLength={max} keyboardType="url" autoCapitalize="none" autoCorrect={false} placeholder="Paste a YouTube, Vimeo or TikTok link"
      error={ok ? null : "That isn't a YouTube, Vimeo or TikTok video link yet."} hint="Copy the link from the video's Share button."
      onChangeText={(t) => {
        setText(t);
        const v = t.trim();
        if (!v) onChange(undefined);
        else if (videoEmbed(v)) onChange(v);
      }} />
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** A date and a time in the phone's own time zone. The site keeps the exact moment, so visitors anywhere count down to it. */
function DateTimeField({ label, value, onChange }: { label: string; value?: string; onChange: (v: unknown) => void }) {
  const start = value ? new Date(value) : null;
  const valid = start && !Number.isNaN(start.getTime());
  const [date, setDate] = useState(valid ? `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}` : "");
  const [time, setTime] = useState(valid ? `${pad(start.getHours())}:${pad(start.getMinutes())}` : "18:00");
  const parse = (d: string, t: string): Date | null => {
    const dm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(d.trim());
    const tm = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
    if (!dm || !tm) return null;
    const at = new Date(+dm[1]!, +dm[2]! - 1, +dm[3]!, +tm[1]!, +tm[2]!);
    return Number.isNaN(at.getTime()) || at.getMonth() !== +dm[2]! - 1 || +tm[1]! > 23 ? null : at;
  };
  const at = parse(date, time);
  const update = (d: string, t: string) => {
    if (!d.trim()) return onChange(undefined);
    const next = parse(d, t);
    if (next) onChange(next.toISOString());
  };
  const bad = !!date.trim() && !at;
  return (
    <View style={{ gap: 8 }}>
      <T v="smallStrong">{label}</T>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 3 }}>
          <Field placeholder="2027-03-14" value={date} keyboardType="numbers-and-punctuation" maxLength={10} accessibilityLabel={`${label}: date, year then month then day`}
            onChangeText={(v) => { setDate(v); update(v, time); }} />
        </View>
        <View style={{ flex: 2 }}>
          <Field placeholder="18:00" value={time} keyboardType="numbers-and-punctuation" maxLength={5} accessibilityLabel={`${label}: time`}
            onChangeText={(v) => { setTime(v); update(date, v); }} />
        </View>
      </View>
      {bad ? (
        <T v="small" tone="danger">Write the date as year-month-day, like 2027-03-14, and the time like 18:00.</T>
      ) : at ? (
        <T v="caption" tone="ink3">
          {at.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
          {at.getTime() < Date.now() ? ". This time has passed, so the site shows the line below instead." : ""}
        </T>
      ) : null}
    </View>
  );
}

function looksLikeAddress(raw: string) {
  const s = raw.trim().toLowerCase();
  if (s.startsWith("mailto:") || s.startsWith("tel:")) return true;
  const host = s.replace(/^https?:\/\//, "").split(/[/?#]/)[0] ?? "";
  return host.includes(".") && !host.endsWith(".") && !s.includes(" ");
}

/** Choose from the site's photos and the business's own, or add a new one from the phone. */
function PhotoPicker({ value, photos, auto, uploading, onPick, onUpload }: {
  value?: string; photos: string[]; auto: boolean; uploading: boolean; onPick: (url: string | undefined) => void; onUpload: () => void;
}) {
  const tile = { width: 72, height: 72, borderRadius: 10, overflow: "hidden" as const, alignItems: "center" as const, justifyContent: "center" as const };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityRole="radiogroup">
      {auto && (
        <Pressable accessibilityRole="radio" accessibilityState={{ checked: !value }} accessibilityLabel="Choose automatically" onPress={() => onPick(undefined)}
          style={{ ...tile, backgroundColor: colors.surface, borderWidth: 2, borderColor: !value ? colors.ink : "transparent" }}>
          <T v="smallStrong">Auto</T>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel="Add a photo from your phone" disabled={uploading} onPress={onUpload}
        style={{ ...tile, borderWidth: 1, borderStyle: "dashed", borderColor: colors.lineStrong }}>
        {uploading ? <ActivityIndicator color={colors.ink} /> : <ImagePlus size={20} color={colors.ink} strokeWidth={1.6} />}
      </Pressable>
      {photos.slice(0, 22).map((src) => (
        <Pressable key={src} accessibilityRole="radio" accessibilityState={{ checked: value === src }} accessibilityLabel="Use this photo" onPress={() => onPick(src)}
          style={{ ...tile, borderWidth: 2, borderColor: value === src ? colors.ink : "transparent" }}>
          <Image source={{ uri: src }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
        </Pressable>
      ))}
      {value && !photos.includes(value) && (
        <View style={{ ...tile, borderWidth: 2, borderColor: colors.ink }}>
          <Image source={{ uri: value }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
        </View>
      )}
    </View>
  );
}
