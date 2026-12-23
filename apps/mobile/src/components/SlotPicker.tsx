import { Pressable, ScrollView, View } from "react-native";
import { dayLabel, time } from "@plug/api-client";
import type { Schemas } from "@/lib/api";
import { Section, T, colors } from "./ui";

type Day = Schemas["BookingViewsSlotDay"];
type Slot = Schemas["BookingViewsSlot"];

const hourIn = (iso: string, timeZone: string) =>
  Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(new Date(iso)));

/** Day strip and a grid of start times, split into morning and later. Used by booking and rescheduling. */
export function SlotPicker({ days, tz, day, onDay, value, onPick }: { days: Day[]; tz: string; day?: string; onDay: (d: string) => void; value?: string; onPick: (s: Slot) => void }) {
  const selected = days.find((x) => x.date === day) ?? days.find((x) => x.slots?.length);
  const slots = selected?.slots ?? [];
  const morning = slots.filter((s) => hourIn(s.start!, tz) < 12);
  const later = slots.filter((s) => hourIn(s.start!, tz) >= 12);

  const grid = (list: Slot[]) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {list.map((s) => {
        const on = value === s.start;
        return (
          <Pressable
            key={s.start}
            testID="slot"
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onPick(s)}
            style={{ width: "31.5%", height: 44, borderRadius: 10, borderWidth: 1, borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : colors.white, alignItems: "center", justifyContent: "center" }}
          >
            <T v="bodyStrong" tone={on ? "white" : "ink"}>{time(s.start, tz)}</T>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={{ gap: 16 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {days.map((x) => {
          const l = dayLabel(x.date!, tz);
          const has = !!x.slots?.length;
          const on = selected?.date === x.date;
          return (
            <Pressable
              key={x.date}
              disabled={!has}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: !has }}
              accessibilityLabel={`${l.weekday} ${l.day} ${l.month}${has ? "" : ", fully booked"}`}
              onPress={() => onDay(x.date!)}
              style={{ width: 58, height: 72, borderRadius: 12, borderWidth: 1, borderColor: on ? colors.ink : colors.line, backgroundColor: on ? colors.ink : colors.white, alignItems: "center", justifyContent: "center", opacity: has ? 1 : 0.4 }}
            >
              <T v="caption" tone={on ? "white" : "ink2"}>{l.weekday}</T>
              <T v="heading" tone={on ? "white" : "ink"}>{l.day}</T>
              <T v="caption" tone={on ? "white" : "ink3"}>{l.month}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      {morning.length > 0 && <Section title="Morning">{grid(morning)}</Section>}
      {later.length > 0 && <Section title="Afternoon and evening">{grid(later)}</Section>}
    </View>
  );
}
