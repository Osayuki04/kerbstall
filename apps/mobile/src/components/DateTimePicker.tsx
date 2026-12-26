import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react-native";
import { Button, IconButton, T, colors } from "./ui";

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const pad = (n: number) => String(n).padStart(2, "0");
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Shown as "Sat 14 March 2027, 18:00" in the phone's time zone. */
export function formatMoment(d: Date) {
  return d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/**
 * A date and time, chosen from a calendar and a clock in a sheet. Works in Expo Go and on the web with no native module.
 * value and onChange are ISO instants; clearing gives undefined.
 */
export function DateTimeField({ label, value, onChange, hint }: { label: string; value?: string; onChange: (iso: string | undefined) => void; hint?: string }) {
  const parsed = value ? new Date(value) : null;
  const at = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T v="small">{label}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${at ? formatMoment(at) : "not set"}. Change`} onPress={() => setOpen(true)} testID="datetime-open"
        style={{ minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <CalendarDays size={18} color={colors.ink2} strokeWidth={1.6} />
        <T v="body" tone={at ? "ink" : "ink3"} style={{ flex: 1 }}>{at ? formatMoment(at) : "Choose a date and time"}</T>
      </Pressable>
      {hint && <T v="caption" tone="ink3">{hint}</T>}
      {open && <Sheet initial={at} onClose={() => setOpen(false)} onDone={(d) => { onChange(d ? d.toISOString() : undefined); setOpen(false); }} />}
    </View>
  );
}

function Sheet({ initial, onClose, onDone }: { initial: Date | null; onClose: () => void; onDone: (d: Date | null) => void }) {
  const insets = useSafeAreaInsets();
  const start = initial ?? (() => { const d = new Date(); d.setDate(d.getDate() + 7); d.setHours(18, 0, 0, 0); return d; })();
  const [day, setDay] = useState(new Date(start.getFullYear(), start.getMonth(), start.getDate()));
  const [month, setMonth] = useState(new Date(start.getFullYear(), start.getMonth(), 1));
  const [hour, setHour] = useState(start.getHours());
  const [minute, setMinute] = useState(Math.round(start.getMinutes() / 5) * 5 % 60);
  const today = new Date();

  // Weeks start on Monday, as in the UK.
  const lead = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  while (cells.length % 7) cells.push(null);
  const result = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);
  const past = result.getTime() < Date.now();

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.35)" }} />
      <View style={{ backgroundColor: colors.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16 + insets.bottom, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <IconButton icon={ChevronLeft} label="Previous month" onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} />
          <T v="heading" center style={{ flex: 1 }}>{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</T>
          <IconButton icon={ChevronRight} label="Next month" onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} />
        </View>
        <View>
          <View style={{ flexDirection: "row" }}>
            {DAYS.map((d) => <T key={d} v="caption" tone="ink3" center style={{ flex: 1 }}>{d}</T>)}
          </View>
          {Array.from({ length: cells.length / 7 }, (_, w) => (
            <View key={w} style={{ flexDirection: "row" }}>
              {cells.slice(w * 7, w * 7 + 7).map((c, i) => {
                if (!c) return <View key={i} style={{ flex: 1, height: 42 }} />;
                const on = sameDay(c, day);
                const isToday = sameDay(c, today);
                return (
                  <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={c.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
                    onPress={() => setDay(c)} style={{ flex: 1, height: 42, alignItems: "center", justifyContent: "center" }}>
                    <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.ink : "transparent", borderWidth: isToday && !on ? 1 : 0, borderColor: colors.ink }}>
                      <T v="body" tone={on ? "white" : "ink"} num>{c.getDate()}</T>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <Strip label="Hour" items={HOURS} value={hour} onPick={setHour} />
        <Strip label="Minute" items={MINUTES} value={minute} onPick={setMinute} />
        <T v="small" tone={past ? "danger" : "ink2"} center>{formatMoment(result)}{past ? ". That time has passed." : ""}</T>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {initial && <Button kind="secondary" title="Clear" style={{ flex: 1 }} onPress={() => onDone(null)} />}
          <Button title="Done" testID="datetime-done" style={{ flex: 2 }} onPress={() => onDone(result)} />
        </View>
      </View>
    </Modal>
  );
}

/** A row of numbers to tap, scrolled so the chosen one is in view. */
function Strip({ label, items, value, onPick }: { label: string; items: number[]; value: number; onPick: (n: number) => void }) {
  const index = Math.max(0, items.indexOf(value));
  return (
    <View style={{ gap: 6 }}>
      <T v="caption" tone="ink2">{label}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentOffset={{ x: Math.max(0, index * 52 - 104), y: 0 }} contentContainerStyle={{ gap: 6 }}>
        {items.map((n) => {
          const on = n === value;
          return (
            <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${label} ${pad(n)}`} onPress={() => onPick(n)}
              style={{ width: 46, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.ink : colors.surface }}>
              <T v="bodyStrong" tone={on ? "white" : "ink"} num>{pad(n)}</T>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
