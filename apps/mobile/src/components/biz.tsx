import { router } from "expo-router";
import { CircleUserRound, Plus, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Alert, Pressable, View } from "react-native";
import { ApiError } from "@plug/api-client";
import { Header, IconButton, T, colors } from "./ui";

/** A readable message from any error the API or the device threw. */
export function errorText(e: unknown, fallback = "That did not work. Try again."): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error && e.message && !/fetch|network/i.test(e.message)) return e.message;
  return fallback;
}

export const showError = (e: unknown) => Alert.alert("Something went wrong", errorText(e));

/** "STEP 3 OF 7" with a segmented progress bar (B02–B08, B30). */
export function Steps({ step, of = 7 }: { step: number; of?: number }) {
  return (
    <View style={{ gap: 8 }} accessible accessibilityLabel={`Step ${step} of ${of}`}>
      <T v="eyebrow" tone="accent">Step {step} of {of}</T>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {Array.from({ length: of }, (_, i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < step ? colors.accent : colors.line }} />
        ))}
      </View>
    </View>
  );
}

/** Onboarding step: back button, progress, title and a line of help. */
export function StepTop({ step, of, title, body, back = true }: { step: number; of?: number; title: string; body?: string; back?: boolean }) {
  return (
    <View style={{ gap: 14 }}>
      {back ? <Header /> : <View style={{ height: 8 }} />}
      <Steps step={step} of={of} />
      <View style={{ gap: 6 }}>
        <T v="title" style={{ fontSize: 26, lineHeight: 32 }}>{title}</T>
        {body && <T tone="ink2">{body}</T>}
      </View>
    </View>
  );
}

/** Tab-screen title with a round green add button (B27, B31, B38, B40–B42). */
export function TabTitle({ title, sub, onAdd, addLabel, right }: { title: string; sub?: string; onAdd?: () => void; addLabel?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 12, minHeight: 56, gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T v="title" style={{ fontSize: 26, lineHeight: 32 }}>{title}</T>
        {sub && <T v="small" tone="ink2">{sub}</T>}
      </View>
      {right}
      {onAdd && <IconButton icon={Plus} tone="accent" label={addLabel ?? `Add to ${title.toLowerCase()}`} onPress={onAdd} />}
      {/* Account, settings and log out, from every business tab. */}
      <IconButton icon={CircleUserRound} label="Account and settings" onPress={() => router.push("/(business)/more")} />
    </View>
  );
}

/** A big option card with a radio (B02, B04). */
export function Choice({ title, sub, on, onPress, icon: I, testID }: { title: string; sub?: string; on: boolean; onPress: () => void; icon?: LucideIcon; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 14, backgroundColor: colors.white, borderWidth: on ? 1.5 : 1, borderColor: on ? colors.accent : colors.line }}>
      {I && (
        <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: on ? colors.surface : colors.surface, alignItems: "center", justifyContent: "center" }}>
          <I size={20} color={on ? colors.accent : colors.ink} strokeWidth={1.75} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <T v="bodyStrong">{title}</T>
        {sub && <T v="small" tone="ink2">{sub}</T>}
      </View>
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 6 : 1.5, borderColor: on ? colors.accent : colors.line, backgroundColor: colors.white }} />
    </Pressable>
  );
}

/** Thin horizontal share bar (B22 "Where bookings come from", B20). */
export function Meter({ value, color = colors.accent }: { value: number; color?: string }) {
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surface, overflow: "hidden" }}>
      <View style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: 6, borderRadius: 3, backgroundColor: color }} />
    </View>
  );
}

/** Columns for B22 "Busiest days": the top bar is ink, the rest surface. */
export function Bars({ data, height = 120 }: { data: { key: string; label: string; count: number }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const top = Math.max(...data.map((d) => d.count));
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10, height: height + 24 }} accessible accessibilityLabel={data.map((d) => `${d.label} ${d.count}`).join(", ")}>
      {data.map((d, i) => (
        <View key={i} style={{ flex: 1, alignItems: "center", gap: 6 }}>
          <View style={{ width: "100%", height: Math.max(6, (d.count / max) * height), borderRadius: 6, backgroundColor: d.count === top && top > 0 ? colors.accent : colors.surface }} />
          <T v="caption" tone="ink3">{d.key}</T>
        </View>
      ))}
    </View>
  );
}

/** Small coloured dot for status (B26 slots, B33 supplies). */
export function Dot({ color = colors.accent }: { color?: string }) {
  return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />;
}

/** The dark card used for money figures (B20, B32). */
export function DarkCard({ children }: { children: ReactNode }) {
  return <View style={{ backgroundColor: colors.inverse, borderRadius: 16, padding: 18, gap: 10 }}>{children}</View>;
}

export function back() {
  if (router.canGoBack()) router.back();
  else router.replace("/(business)/(tabs)");
}
