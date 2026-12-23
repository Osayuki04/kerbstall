import { colors, fontFamily, radius, size } from "@plug/design";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, Minus, Plus, type LucideIcon } from "lucide-react-native";
import { useEffect, useRef, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { initials } from "@plug/api-client";

export { colors };

/** Kerbstall app components: black and white, one family, hairlines instead of shadows. See DESIGN.md. */

const FONT = { 400: fontFamily.regular, 500: fontFamily.medium, 600: fontFamily.semibold, 700: fontFamily.bold } as const;
const NUM: TextStyle = { fontVariant: ["tabular-nums"] };
const STROKE = size.iconStroke;

const VARIANTS = {
  hero: { fontSize: 36, lineHeight: 40, fontFamily: FONT[600], letterSpacing: -1.2 },
  display: { fontSize: 30, lineHeight: 34, fontFamily: FONT[600], letterSpacing: -0.9 },
  title: { fontSize: 22, lineHeight: 28, fontFamily: FONT[600], letterSpacing: -0.5 },
  heading: { fontSize: 17, lineHeight: 22, fontFamily: FONT[600], letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 22, fontFamily: FONT[400] },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontFamily: FONT[600] },
  small: { fontSize: 13, lineHeight: 18, fontFamily: FONT[400] },
  smallStrong: { fontSize: 13, lineHeight: 18, fontFamily: FONT[600] },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: FONT[500] },
  /** Old name: renders as a quiet caption. Never put it above a heading. */
  eyebrow: { fontSize: 13, lineHeight: 18, fontFamily: FONT[500] },
} satisfies Record<string, TextStyle>;

type Variant = keyof typeof VARIANTS;
type Tone = "ink" | "ink2" | "ink3" | "accent" | "white" | "danger";
const TONE: Record<Tone, string> = { ink: colors.ink, ink2: colors.ink2, ink3: colors.ink3, accent: colors.ink, white: colors.white, danger: colors.danger };

export function T({ v = "body", tone = "ink", style, children, lines, center, num, testID, accessibilityLabel, accessibilityRole }: { v?: Variant; tone?: Tone; style?: StyleProp<TextStyle>; children: ReactNode; lines?: number; center?: boolean; num?: boolean; testID?: string; accessibilityLabel?: string; accessibilityRole?: "header" | "alert" | "text" }) {
  return (
    <Text
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole ?? (v === "hero" || v === "display" || v === "title" ? "header" : undefined)}
      numberOfLines={lines}
      style={[VARIANTS[v], { color: TONE[tone] }, tone === "accent" && { fontFamily: FONT[600] }, num && NUM, center && { textAlign: "center" }, style]}
      maxFontSizeMultiplier={1.6}
    >
      {children}
    </Text>
  );
}

export const icon = (I: LucideIcon, color: string = colors.ink, s = 22) => <I size={s} color={color} strokeWidth={STROKE} />;

const tap = () => {
  if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => undefined);
};

/** A screen: safe area, background, optional scroll with pull to refresh, and a bottom bar above the home indicator. */
export function Screen({
  children,
  scroll = true,
  bg = colors.bg,
  bottom,
  footer,
  refreshing,
  onRefresh,
  pad = true,
  edges = ["top"],
}: {
  children: ReactNode;
  scroll?: boolean;
  bg?: string;
  /** Sits in a white bar with a hairline above it. */
  bottom?: ReactNode;
  /** Sits as is: for the Ticket. */
  footer?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  pad?: boolean;
  edges?: ("top" | "bottom")[];
}) {
  const inner = pad ? { paddingHorizontal: 20, paddingBottom: 40, gap: 18 } : { paddingBottom: 40 };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }} edges={edges}>
      {/* Android resizes for the keyboard itself; iOS needs the padding so lower fields and the bottom bar stay visible. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={inner}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.ink} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
      {bottom && <BottomBar>{bottom}</BottomBar>}
      {footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function BottomBar({ children }: { children: ReactNode }) {
  const inset = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(12, inset.bottom), gap: 8 }}>
      {children}
    </View>
  );
}

/** The black bar at the bottom of a booking or order: what it costs, and the one thing to do next. */
export function Ticket({ label, total, action, onPress, disabled, loading, testID }: { label: string; total: string; action: string; onPress: () => void; disabled?: boolean; loading?: boolean; testID?: string }) {
  const inset = useSafeAreaInsets();
  const off = disabled || loading;
  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: Math.max(12, inset.bottom), backgroundColor: colors.bg }}>
      <View style={{ backgroundColor: colors.inverse, borderRadius: radius.card, paddingLeft: 18, padding: 10, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ flex: 1 }}>
          <T v="caption" style={{ color: colors.onInverse2 }}>{label}</T>
          <T v="heading" tone="white" num lines={1}>{total}</T>
        </View>
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={action}
          accessibilityState={{ disabled: !!off, busy: !!loading }}
          disabled={off}
          onPress={() => { tap(); onPress(); }}
          style={({ pressed }) => ({ height: 44, borderRadius: radius.button, paddingHorizontal: 20, backgroundColor: colors.white, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, opacity: off ? 0.45 : pressed ? 0.85 : 1 })}
        >
          {loading && <ActivityIndicator color={colors.ink} size="small" />}
          <Text style={{ fontFamily: FONT[600], fontSize: 15, color: colors.ink }} maxFontSizeMultiplier={1.3}>{action}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Top bar: back button, centred title, optional action on the right. `large` puts a big title on the left. */
export function Header({ title, back = true, right, large }: { title?: string; back?: boolean; right?: ReactNode; large?: boolean }) {
  if (large) {
    return (
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingTop: 14, minHeight: 60, gap: 12 }}>
        <T v="display" style={{ flex: 1 }}>{title}</T>
        {right}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 6, minHeight: 54, gap: 12 }}>
      {back ? <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} /> : <View style={{ width: 40 }} />}
      <T v="heading" style={{ flex: 1, textAlign: "center" }} lines={1}>{title}</T>
      <View style={{ minWidth: 40, alignItems: "flex-end" }}>{right}</View>
    </View>
  );
}

export function IconButton({ icon: I, label, onPress, tone = "white", size: s = 40 }: { icon: LucideIcon; label: string; onPress: () => void; tone?: "white" | "accent"; size?: number }) {
  const solid = tone === "accent";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({ width: s, height: s, borderRadius: s / 2, alignItems: "center", justifyContent: "center", backgroundColor: solid ? colors.ink : colors.white, borderWidth: solid ? 0 : 1, borderColor: colors.line, opacity: pressed ? 0.6 : 1 })}
    >
      <I size={19} color={solid ? colors.white : colors.ink} strokeWidth={STROKE} />
    </Pressable>
  );
}

type ButtonKind = "primary" | "secondary" | "quiet" | "danger" | "ghost";
export function Button({ title, onPress, kind = "primary", disabled, loading, small, icon: I, style, testID }: { title: string; onPress?: () => void; kind?: ButtonKind; disabled?: boolean; loading?: boolean; small?: boolean; icon?: LucideIcon; style?: StyleProp<ViewStyle>; testID?: string }) {
  const bg = { primary: colors.accent, secondary: colors.white, quiet: colors.surface, danger: colors.white, ghost: "transparent" }[kind];
  const fg = { primary: colors.white, secondary: colors.ink, quiet: colors.ink, danger: colors.danger, ghost: colors.ink }[kind];
  const bordered = kind === "secondary" || kind === "danger";
  const off = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      accessibilityLabel={title}
      disabled={off}
      onPress={onPress ? () => { if (kind === "primary") tap(); onPress(); } : undefined}
      style={({ pressed }) => [
        {
          height: small ? size.buttonSmall : size.button,
          borderRadius: small ? 8 : radius.button,
          backgroundColor: pressed && kind === "primary" ? colors.accentPressed : pressed && kind === "quiet" ? colors.surface2 : bg,
          paddingHorizontal: small ? 14 : 22,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          borderWidth: bordered ? 1 : 0,
          borderColor: pressed ? colors.ink : colors.lineStrong,
          opacity: off ? 0.4 : pressed && (kind === "secondary" || kind === "ghost" || kind === "danger") ? 0.7 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} size="small" /> : I ? <I size={18} color={fg} strokeWidth={STROKE} /> : null}
      <Text style={{ color: fg, fontFamily: FONT[600], fontSize: small ? 14 : 15, letterSpacing: -0.15 }} maxFontSizeMultiplier={1.4}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, error, hint, style, ...props }: TextInputProps & { label?: string; error?: string | null; hint?: string }) {
  const focused = useRef(false);
  return (
    <View style={{ gap: 6 }}>
      {label && <T v="small" style={{ fontFamily: FONT[500] }}>{label}</T>}
      <FocusInput {...props} focusedRef={focused} invalid={!!error} accessibilityLabel={label ?? props.placeholder} style={style} />
      {error ? <T v="small" tone="danger" accessibilityRole="alert">{error}</T> : hint ? <T v="caption" tone="ink3">{hint}</T> : null}
    </View>
  );
}

function FocusInput({ focusedRef, invalid, style, multiline, ...props }: TextInputProps & { focusedRef: React.MutableRefObject<boolean>; invalid?: boolean }) {
  const on = useRef(new Animated.Value(0)).current;
  const run = (to: number) => Animated.timing(on, { toValue: to, duration: 120, useNativeDriver: false }).start();
  return (
    <Animated.View
      style={{
        borderRadius: radius.input,
        borderWidth: on.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }),
        borderColor: invalid ? colors.danger : (on.interpolate({ inputRange: [0, 1], outputRange: [colors.line, colors.ink] }) as unknown as string),
        backgroundColor: colors.white,
      }}
    >
      <TextInput
        placeholderTextColor={colors.ink3}
        selectionColor={colors.ink}
        cursorColor={colors.ink}
        multiline={multiline}
        onFocus={(e) => { focusedRef.current = true; run(1); props.onFocus?.(e); }}
        onBlur={(e) => { focusedRef.current = false; run(0); props.onBlur?.(e); }}
        style={[{ minHeight: multiline ? 104 : size.input - 2, paddingHorizontal: 14, paddingVertical: multiline ? 13 : 0, fontFamily: FONT[400], fontSize: 15, color: colors.ink, textAlignVertical: multiline ? "top" : "center" }, style]}
        {...props}
      />
    </Animated.View>
  );
}

export function Chip({ label, on, onPress, icon: I }: { label: string; on?: boolean; onPress?: () => void; icon?: LucideIcon }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={onPress ? () => { tap(); onPress(); } : undefined}
      style={({ pressed }) => ({ height: size.chip, borderRadius: radius.pill, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: on ? colors.ink : colors.white, borderWidth: 1, borderColor: on || pressed ? colors.ink : colors.line })}
    >
      {I && <I size={15} color={on ? colors.white : colors.ink} strokeWidth={STROKE} />}
      <Text style={{ fontFamily: FONT[500], fontSize: 14, color: on ? colors.white : colors.ink }} maxFontSizeMultiplier={1.4}>{label}</Text>
    </Pressable>
  );
}

export function Chips({ children }: { children: ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>{children}</ScrollView>;
}

/** A hairline card. `tint` makes it a quiet grey panel instead (fill, no line). */
export function Card({ children, style, onPress, tint }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; tint?: boolean }) {
  const s: StyleProp<ViewStyle> = [{ backgroundColor: tint ? colors.surface : colors.white, borderRadius: radius.card, borderWidth: tint ? 0 : 1, borderColor: colors.line, padding: 16, gap: 8 }, style];
  if (!onPress) return <View style={s}>{children}</View>;
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s, pressed && { borderColor: colors.ink }]}>{children}</Pressable>;
}

/** Rows separated by hairlines, without a box: the page itself is the container. */
export function List({ children }: { children: ReactNode }) {
  const items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line }}>
      {items.map((c, i) => <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.line } : undefined}>{c as ReactNode}</View>)}
    </View>
  );
}

export function Row({ title, sub, left, right, onPress, chevron, testID }: { title: ReactNode; sub?: ReactNode; left?: ReactNode; right?: ReactNode; onPress?: () => void; chevron?: boolean; testID?: string }) {
  const body = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 13, minHeight: 58 }}>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        {typeof title === "string" ? <T v="bodyStrong" lines={2}>{title}</T> : title}
        {sub ? typeof sub === "string" ? <T v="small" tone="ink2" lines={2}>{sub}</T> : sub : null}
      </View>
      {typeof right === "string" ? <T v="small" tone="ink2" num>{right}</T> : right}
      {chevron && <ChevronRight size={18} color={colors.ink3} strokeWidth={STROKE} />}
    </View>
  );
  if (!onPress) return body;
  return <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}>{body}</Pressable>;
}

export function Avatar({ name, src, size: s = 44 }: { name?: string; src?: string | null; size?: number }) {
  if (src) return <Image source={src} style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: colors.surface }} accessibilityIgnoresInvertColors />;
  return (
    <View accessible={false} style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: FONT[600], fontSize: s * 0.36, color: colors.ink, letterSpacing: -0.3 }}>{initials(name)}</Text>
    </View>
  );
}

type BadgeKind = "positive" | "neutral" | "danger" | "warn" | "solid" | "outline";
export function Badge({ label, kind = "positive" }: { label: string; kind?: BadgeKind }) {
  const map: Record<BadgeKind, [string, string, string?]> = {
    positive: [colors.ink, colors.white],
    solid: [colors.ink, colors.white],
    neutral: [colors.surface, colors.ink2],
    outline: [colors.white, colors.ink, colors.lineStrong],
    danger: [colors.dangerTint, colors.danger],
    warn: [colors.warningTint, colors.warning],
  };
  const [bg, fg, line] = map[kind];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 9, height: 22, justifyContent: "center", alignSelf: "flex-start", borderWidth: line ? 1 : 0, borderColor: line }}>
      <Text style={{ fontFamily: FONT[500], fontSize: 12, color: fg }} maxFontSizeMultiplier={1.3}>{label}</Text>
    </View>
  );
}

export function Photo({ uri, height = 200, radius: r = 0, style }: { uri?: string | null; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  if (!uri) return <View style={[{ height, borderRadius: r, backgroundColor: colors.surface }, style]} />;
  return <Image source={uri} style={[{ height, borderRadius: r, backgroundColor: colors.surface }, style as object]} contentFit="cover" transition={180} accessibilityIgnoresInvertColors />;
}

export function Divider({ space = 0 }: { space?: number }) {
  return <View style={{ height: 1, backgroundColor: colors.line, marginVertical: space }} />;
}

export function SumRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={[{ flexDirection: "row", justifyContent: "space-between", gap: 16, paddingVertical: 5 }, strong && { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 6, paddingTop: 11 }]}>
      <T v={strong ? "bodyStrong" : "body"} tone={strong ? "ink" : "ink2"}>{label}</T>
      <T v={strong ? "bodyStrong" : "body"} tone={strong ? "ink" : "ink2"} num>{value}</T>
    </View>
  );
}

export function Note({ children, icon: I }: { children: ReactNode; icon?: LucideIcon }) {
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.md, padding: 14, flexDirection: "row", gap: 10 }}>
      {I && <I size={17} color={colors.ink} strokeWidth={STROKE} />}
      <T v="small" tone="ink2" style={{ flex: 1 }}>{children}</T>
    </View>
  );
}

export function Toggle({ label, sub, value, onChange, disabled }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }}>
      <View style={{ flex: 1 }}>
        <T v="bodyStrong">{label}</T>
        {sub && <T v="small" tone="ink2">{sub}</T>}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: colors.ink, false: colors.surface2 }} thumbColor={colors.white} ios_backgroundColor={colors.surface2} />
    </View>
  );
}

/** A titled block. The title is the only label: no captions above it. */
export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 12, marginTop: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <T v="title" style={{ fontSize: 19, lineHeight: 24 }}>{title}</T>
        {action}
      </View>
      {children}
    </View>
  );
}

export function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={10} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
      <T v="small" style={{ fontFamily: FONT[600], textDecorationLine: "underline" }}>{label}</T>
    </Pressable>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} style={{ paddingVertical: 48, alignItems: "center", gap: 10 }}>
      <ActivityIndicator color={colors.ink} />
      <T v="small" tone="ink2">{label}</T>
    </View>
  );
}

export function Skeleton({ h = 16, w = "100%" as number | `${number}%`, r = 8 }: { h?: number; w?: number | `${number}%`; r?: number }) {
  const o = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([Animated.timing(o, { toValue: 1, duration: 750, useNativeDriver: true }), Animated.timing(o, { toValue: 0.55, duration: 750, useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [o]);
  return <Animated.View style={{ height: h, width: w, borderRadius: r, backgroundColor: colors.surface2, opacity: o }} />;
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Loading" style={{ gap: 18, paddingVertical: 8 }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          <Skeleton h={48} w={48} r={10} />
          <View style={{ flex: 1, gap: 8 }}><Skeleton h={14} w="60%" /><Skeleton h={12} w="38%" /></View>
        </View>
      ))}
    </View>
  );
}

export function Empty({ title, body, action, icon: I = Inbox }: { title: string; body?: string; action?: ReactNode; icon?: LucideIcon }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 48, paddingHorizontal: 28, gap: 8 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center", marginBottom: 6 }}>
        <I size={22} color={colors.ink} strokeWidth={STROKE} />
      </View>
      <T v="heading" center>{title}</T>
      {body && <T v="small" tone="ink2" center style={{ maxWidth: 300 }}>{body}</T>}
      {action && <View style={{ marginTop: 10 }}>{action}</View>}
    </View>
  );
}

export function ErrorView({ message, retry }: { message?: string; retry?: () => void }) {
  return (
    <View accessibilityRole="alert" style={{ alignItems: "center", paddingVertical: 48, paddingHorizontal: 28, gap: 8 }}>
      <AlertCircle size={26} color={colors.ink} strokeWidth={STROKE} />
      <T v="heading" center>Something went wrong</T>
      <T v="small" tone="ink2" center>{message ?? "Check your connection and try again."}</T>
      {retry && <Button title="Try again" kind="secondary" small onPress={retry} style={{ marginTop: 8 }} />}
    </View>
  );
}

/** Loading, error and empty states for a query, in that order, then the content. */
export function Async<D>({ q, empty, children, skeleton }: { q: { isLoading: boolean; isError: boolean; error?: unknown; data?: D; refetch: () => unknown }; empty?: (data: D) => ReactNode | null; children: (data: D) => ReactNode; skeleton?: ReactNode }) {
  if (q.isLoading) return <>{skeleton ?? <ListSkeleton />}</>;
  if (q.isError || q.data === undefined) return <ErrorView message={q.error instanceof Error ? q.error.message : undefined} retry={() => q.refetch()} />;
  const e = empty?.(q.data);
  if (e) return <>{e}</>;
  return <>{children(q.data)}</>;
}

export function Stepper({ value, onChange, min = 0, max = 99, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  const btn = (disabled: boolean): ViewStyle => ({ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.3 : 1 });
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, padding: 2 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`One less ${label}`} disabled={value <= min} hitSlop={4} onPress={() => { tap(); onChange(value - 1); }} style={btn(value <= min)}><Minus size={16} color={colors.ink} strokeWidth={2} /></Pressable>
      <T v="bodyStrong" num style={{ minWidth: 22, textAlign: "center" }}>{value}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`One more ${label}`} disabled={value >= max} hitSlop={4} onPress={() => { tap(); onChange(value + 1); }} style={btn(value >= max)}><Plus size={16} color={colors.ink} strokeWidth={2} /></Pressable>
    </View>
  );
}

export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: colors.surface, borderRadius: radius.md, padding: 3 }}>
      {options.map((o) => {
        const on = value === o.key;
        return (
          <Pressable key={o.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { tap(); onChange(o.key); }} style={{ flex: 1, height: 34, borderRadius: 7, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.white : "transparent", borderWidth: on ? 1 : 0, borderColor: colors.line }}>
            <T v="small" tone={on ? "ink" : "ink2"} style={{ fontFamily: on ? FONT[600] : FONT[500] }}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A figure: label, number, and an optional line under it. Sits in a row, ruled in black above. */
export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={{ flex: 1, borderTopWidth: 1, borderTopColor: colors.ink, paddingTop: 10, gap: 2 }}>
      <T v="caption" tone="ink2">{label}</T>
      <T v="title" num>{value}</T>
      {sub && <T v="caption" tone="ink3">{sub}</T>}
    </View>
  );
}
