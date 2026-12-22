import { colors, radius } from "@plug/ui-tokens";
import { Image } from "expo-image";
import { router } from "expo-router";
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, type LucideIcon } from "lucide-react-native";
import { useEffect, useRef, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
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

const FONT = { 400: "DMSans_400Regular", 500: "DMSans_500Medium", 600: "DMSans_600SemiBold", 700: "DMSans_700Bold" } as const;

const VARIANTS = {
  display: { fontSize: 30, lineHeight: 36, fontFamily: FONT[700], letterSpacing: -0.8 },
  title: { fontSize: 22, lineHeight: 28, fontFamily: FONT[600] },
  heading: { fontSize: 17, lineHeight: 22, fontFamily: FONT[600] },
  body: { fontSize: 15, lineHeight: 22, fontFamily: FONT[400] },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontFamily: FONT[600] },
  small: { fontSize: 13, lineHeight: 18, fontFamily: FONT[500] },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: FONT[500] },
  eyebrow: { fontSize: 12, lineHeight: 16, fontFamily: FONT[600], letterSpacing: 0.6, textTransform: "uppercase" as const },
} satisfies Record<string, TextStyle>;

type Variant = keyof typeof VARIANTS;
type Tone = "ink" | "ink2" | "ink3" | "green" | "white" | "danger";
const TONE: Record<Tone, string> = { ink: colors.ink, ink2: colors.ink2, ink3: colors.ink3, green: colors.green, white: colors.white, danger: colors.danger };

export function T({ v = "body", tone = "ink", style, children, lines, center, testID, accessibilityLabel, accessibilityRole }: { v?: Variant; tone?: Tone; style?: StyleProp<TextStyle>; children: ReactNode; lines?: number; center?: boolean; testID?: string; accessibilityLabel?: string; accessibilityRole?: "header" | "alert" | "text" }) {
  return (
    <Text testID={testID} accessibilityLabel={accessibilityLabel} accessibilityRole={accessibilityRole ?? (v === "display" || v === "title" ? "header" : undefined)} numberOfLines={lines} style={[VARIANTS[v], { color: TONE[tone] }, center && { textAlign: "center" }, style]} maxFontSizeMultiplier={1.6}>
      {children}
    </Text>
  );
}

export const icon = (I: LucideIcon, color: string = colors.ink, size = 22) => <I size={size} color={color} strokeWidth={1.75} />;

/** A screen: safe area, background, optional scroll with pull to refresh, and a bottom bar that sits above the home indicator. */
export function Screen({
  children,
  scroll = true,
  bg = colors.bg,
  bottom,
  refreshing,
  onRefresh,
  pad = true,
  edges = ["top"],
}: {
  children: ReactNode;
  scroll?: boolean;
  bg?: string;
  bottom?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  pad?: boolean;
  edges?: ("top" | "bottom")[];
}) {
  const inner = pad ? { paddingHorizontal: 20, paddingBottom: 32, gap: 16 } : { paddingBottom: 32 };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }} edges={edges}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={inner}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.green} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
      {bottom && <BottomBar>{bottom}</BottomBar>}
    </SafeAreaView>
  );
}

export function BottomBar({ children }: { children: ReactNode }) {
  const inset = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 20, paddingTop: 14, paddingBottom: Math.max(14, inset.bottom), gap: 8 }}>
      {children}
    </View>
  );
}

/** Top bar: round back button, centred title, optional action on the right. */
export function Header({ title, back = true, right, large }: { title?: string; back?: boolean; right?: ReactNode; large?: boolean }) {
  if (large) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 12, minHeight: 56 }}>
        <T v="title" style={{ fontSize: 26, lineHeight: 32 }}>{title}</T>
        {right}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 8, minHeight: 56, gap: 12 }}>
      {back ? <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} /> : <View style={{ width: 44 }} />}
      <T v="heading" style={{ flex: 1, textAlign: "center" }} lines={1}>{title}</T>
      <View style={{ minWidth: 44, alignItems: "flex-end" }}>{right}</View>
    </View>
  );
}

export function IconButton({ icon: I, label, onPress, tone = "white", size = 44 }: { icon: LucideIcon; label: string; onPress: () => void; tone?: "white" | "green"; size?: number }) {
  const green = tone === "green";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: green ? colors.green : colors.white, borderWidth: green ? 0 : 1, borderColor: colors.line, opacity: pressed ? 0.7 : 1 })}
    >
      <I size={20} color={green ? colors.white : colors.ink} strokeWidth={1.75} />
    </Pressable>
  );
}

type ButtonKind = "primary" | "secondary" | "tint" | "danger" | "dark";
export function Button({ title, onPress, kind = "primary", disabled, loading, small, icon: I, style, testID }: { title: string; onPress?: () => void; kind?: ButtonKind; disabled?: boolean; loading?: boolean; small?: boolean; icon?: LucideIcon; style?: StyleProp<ViewStyle>; testID?: string }) {
  const bg = { primary: colors.green, secondary: colors.white, tint: colors.tint, danger: colors.white, dark: colors.ink }[kind];
  const fg = { primary: colors.white, secondary: colors.ink, tint: colors.greenDark, danger: colors.danger, dark: colors.white }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      accessibilityLabel={title}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        { height: small ? 40 : 52, borderRadius: small ? 10 : radius.button, backgroundColor: bg, paddingHorizontal: small ? 14 : 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: kind === "secondary" || kind === "danger" ? 1 : 0, borderColor: colors.line, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : I ? <I size={18} color={fg} strokeWidth={1.75} /> : null}
      <Text style={{ color: fg, fontFamily: FONT[600], fontSize: small ? 14 : 16 }} maxFontSizeMultiplier={1.4}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, error, hint, style, ...props }: TextInputProps & { label?: string; error?: string | null; hint?: string }) {
  const focused = useRef(false);
  return (
    <View style={{ gap: 6 }}>
      {label && <T v="small" tone="ink2">{label}</T>}
      <FocusInput {...props} focusedRef={focused} invalid={!!error} accessibilityLabel={label ?? props.placeholder} style={style} />
      {error ? <T v="small" tone="danger">{error}</T> : hint ? <T v="caption" tone="ink3">{hint}</T> : null}
    </View>
  );
}

function FocusInput({ focusedRef, invalid, style, multiline, ...props }: TextInputProps & { focusedRef: React.MutableRefObject<boolean>; invalid?: boolean }) {
  const border = useRef(new Animated.Value(0)).current;
  return (
    <Animated.View style={{ borderRadius: radius.input, borderWidth: border.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }), borderColor: invalid ? colors.danger : border.interpolate({ inputRange: [0, 1], outputRange: [colors.line, colors.green] }) as unknown as string, backgroundColor: colors.white }}>
      <TextInput
        placeholderTextColor={colors.ink3}
        multiline={multiline}
        onFocus={(e) => { focusedRef.current = true; Animated.timing(border, { toValue: 1, duration: 120, useNativeDriver: false }).start(); props.onFocus?.(e); }}
        onBlur={(e) => { focusedRef.current = false; Animated.timing(border, { toValue: 0, duration: 120, useNativeDriver: false }).start(); props.onBlur?.(e); }}
        style={[{ minHeight: multiline ? 96 : 50, paddingHorizontal: 16, paddingVertical: multiline ? 14 : 0, fontFamily: FONT[400], fontSize: 15, color: colors.ink, textAlignVertical: multiline ? "top" : "center" }, style]}
        {...props}
      />
    </Animated.View>
  );
}

export function Chip({ label, on, onPress, icon: I }: { label: string; on?: boolean; onPress?: () => void; icon?: LucideIcon }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={{ height: 34, borderRadius: 17, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: on ? colors.ink : colors.white, borderWidth: 1, borderColor: on ? colors.ink : colors.line }}>
      {I && <I size={15} color={on ? colors.white : colors.ink} strokeWidth={1.75} />}
      <Text style={{ fontFamily: FONT[500], fontSize: 14, color: on ? colors.white : colors.ink }}>{label}</Text>
    </Pressable>
  );
}

export function Chips({ children }: { children: ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>{children}</ScrollView>;
}

export function Card({ children, style, onPress, tint }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; tint?: boolean }) {
  const s: StyleProp<ViewStyle> = [{ backgroundColor: tint ? colors.tint : colors.white, borderRadius: radius.card, borderWidth: tint ? 0 : 1, borderColor: colors.line, padding: 16, gap: 8 }, style];
  if (!onPress) return <View style={s}>{children}</View>;
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s, { opacity: pressed ? 0.85 : 1 }]}>{children}</Pressable>;
}

/** A list of rows inside a white card, separated by hairlines (as on B15, C14). */
export function List({ children }: { children: ReactNode }) {
  const items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <View style={{ backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 }}>
      {items.map((c, i) => <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.line } : undefined}>{c as ReactNode}</View>)}
    </View>
  );
}

export function Row({ title, sub, left, right, onPress, chevron, testID }: { title: ReactNode; sub?: ReactNode; left?: ReactNode; right?: ReactNode; onPress?: () => void; chevron?: boolean; testID?: string }) {
  const body = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, minHeight: 56 }}>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        {typeof title === "string" ? <T v="bodyStrong" lines={2}>{title}</T> : title}
        {sub ? typeof sub === "string" ? <T v="small" tone="ink2" lines={2}>{sub}</T> : sub : null}
      </View>
      {typeof right === "string" ? <T v="small" tone="ink2">{right}</T> : right}
      {chevron && <ChevronRight size={18} color={colors.ink3} strokeWidth={1.75} />}
    </View>
  );
  if (!onPress) return body;
  return <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>{body}</Pressable>;
}

export function Avatar({ name, src, size = 44 }: { name?: string; src?: string | null; size?: number }) {
  if (src) return <Image source={src} style={{ width: size, height: size, borderRadius: size / 2 }} accessibilityIgnoresInvertColors />;
  return (
    <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.tint, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: FONT[600], fontSize: size * 0.34, color: colors.greenDark }}>{initials(name)}</Text>
    </View>
  );
}

export function Badge({ label, kind = "green" }: { label: string; kind?: "green" | "cream" | "danger" | "warn" | "dark" }) {
  const map = { green: [colors.tint, colors.greenDark], cream: [colors.cream, colors.ink2], danger: [colors.dangerTint, colors.danger], warn: [colors.warningTint, colors.warning], dark: [colors.ink, colors.white] } as const;
  const [bg, fg] = map[kind];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 8, height: 22, justifyContent: "center", alignSelf: "flex-start" }}>
      <Text style={{ fontFamily: FONT[600], fontSize: 12, color: fg }}>{label}</Text>
    </View>
  );
}

export function Photo({ uri, height = 200, radius: r = 0, style }: { uri?: string | null; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  if (!uri) return <View style={[{ height, borderRadius: r, backgroundColor: colors.cream }, style]} />;
  return <Image source={uri} style={[{ height, borderRadius: r, backgroundColor: colors.cream }, style as object]} contentFit="cover" transition={150} accessibilityIgnoresInvertColors />;
}

export function Divider({ space = 0 }: { space?: number }) {
  return <View style={{ height: 1, backgroundColor: colors.line, marginVertical: space }} />;
}

export function SumRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 5 }}>
      <T v={strong ? "bodyStrong" : "body"} tone={strong ? "ink" : "ink2"}>{label}</T>
      <T v={strong ? "bodyStrong" : "body"} tone={strong ? "ink" : "ink2"}>{value}</T>
    </View>
  );
}

export function Note({ children, icon: I }: { children: ReactNode; icon?: LucideIcon }) {
  return (
    <View style={{ backgroundColor: colors.cream, borderRadius: 12, padding: 14, flexDirection: "row", gap: 10 }}>
      {I && <I size={17} color={colors.ink2} strokeWidth={1.75} />}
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
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: colors.green, false: colors.line }} thumbColor={colors.white} />
    </View>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <T v="heading">{title}</T>
        {action}
      </View>
      {children}
    </View>
  );
}

export function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="link" onPress={onPress} hitSlop={8}><T v="small" tone="green" style={{ fontFamily: FONT[600] }}>{label}</T></Pressable>;
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} style={{ paddingVertical: 48, alignItems: "center", gap: 10 }}>
      <ActivityIndicator color={colors.green} />
      <T v="small" tone="ink2">{label}</T>
    </View>
  );
}

export function Skeleton({ h = 16, w = "100%" as number | `${number}%`, r = 8 }: { h?: number; w?: number | `${number}%`; r?: number }) {
  const o = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([Animated.timing(o, { toValue: 1, duration: 700, useNativeDriver: true }), Animated.timing(o, { toValue: 0.5, duration: 700, useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [o]);
  return <Animated.View style={{ height: h, width: w, borderRadius: r, backgroundColor: colors.cream, opacity: o }} />;
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Loading" style={{ gap: 16, paddingVertical: 8 }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Skeleton h={44} w={44} r={22} />
          <View style={{ flex: 1, gap: 8 }}><Skeleton h={14} w="60%" /><Skeleton h={12} w="40%" /></View>
        </View>
      ))}
    </View>
  );
}

export function Empty({ title, body, action, icon: I = Inbox }: { title: string; body?: string; action?: ReactNode; icon?: LucideIcon }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 40, paddingHorizontal: 24, gap: 8 }}>
      <I size={28} color={colors.ink3} strokeWidth={1.75} />
      <T v="heading" center>{title}</T>
      {body && <T v="small" tone="ink2" center>{body}</T>}
      {action && <View style={{ marginTop: 8 }}>{action}</View>}
    </View>
  );
}

export function ErrorView({ message, retry }: { message?: string; retry?: () => void }) {
  return (
    <View accessibilityRole="alert" style={{ alignItems: "center", paddingVertical: 40, paddingHorizontal: 24, gap: 8 }}>
      <AlertCircle size={28} color={colors.ink3} strokeWidth={1.75} />
      <T v="heading" center>Something went wrong</T>
      <T v="small" tone="ink2" center>{message ?? "Check your connection and try again."}</T>
      {retry && <Button title="Try again" kind="secondary" small onPress={retry} style={{ marginTop: 8 }} />}
    </View>
  );
}

/** Loading, error and empty states for a query, in that order, then the content. */
export function Async<T>({ q, empty, children, skeleton }: { q: { isLoading: boolean; isError: boolean; error?: unknown; data?: T; refetch: () => unknown }; empty?: (data: T) => ReactNode | null; children: (data: T) => ReactNode; skeleton?: ReactNode }) {
  if (q.isLoading) return <>{skeleton ?? <ListSkeleton />}</>;
  if (q.isError || q.data === undefined) return <ErrorView message={q.error instanceof Error ? q.error.message : undefined} retry={() => q.refetch()} />;
  const e = empty?.(q.data);
  if (e) return <>{e}</>;
  return <>{children(q.data)}</>;
}

export function Stepper({ value, onChange, min = 0, max = 99, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`One less ${label}`} disabled={value <= min} onPress={() => onChange(value - 1)} style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center", opacity: value <= min ? 0.4 : 1, backgroundColor: colors.white }}><T v="heading">−</T></Pressable>
      <T v="heading" style={{ minWidth: 20, textAlign: "center" }}>{value}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`One more ${label}`} disabled={value >= max} onPress={() => onChange(value + 1)} style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center", opacity: value >= max ? 0.4 : 1, backgroundColor: colors.white }}><T v="heading">+</T></Pressable>
    </View>
  );
}

export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: colors.cream, borderRadius: 12, padding: 4 }}>
      {options.map((o) => (
        <Pressable key={o.key} accessibilityRole="tab" accessibilityState={{ selected: value === o.key }} onPress={() => onChange(o.key)} style={{ flex: 1, height: 36, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: value === o.key ? colors.white : "transparent" }}>
          <T v="small" tone={value === o.key ? "ink" : "ink2"}>{o.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 2 }}>
      <T v="caption" tone="ink2">{label}</T>
      <T v="title">{value}</T>
      {sub && <T v="caption" tone="ink3">{sub}</T>}
    </View>
  );
}
