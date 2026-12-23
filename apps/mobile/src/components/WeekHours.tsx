import { useState } from "react";
import { Switch, View } from "react-native";
import { Button, Chip, Chips, List, T, colors } from "@/components/ui";
import { clock } from "@/lib/tz";

import { DAYS, TIMES, type Day } from "@/lib/week";

export { DAYS, closedWeek, fromShifts, toRows, validWeek, type Day, type Shift } from "@/lib/week";

/** One stretch a day: open or closed, and from and until when. */
export function WeekHours({ value, onChange }: { value: Day[]; onChange: (v: Day[]) => void }) {
  const [editing, setEditing] = useState<number | null>(null);
  const set = (i: number, patch: Partial<Day>) => onChange(value.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  return (
    <List>
      {value.map((d, i) => (
        <View key={DAYS[i]} style={{ paddingVertical: 10, gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <T v="bodyStrong" style={{ width: 100 }}>{DAYS[i]}</T>
            <T v="small" tone={d.open ? "ink" : "ink3"} style={{ flex: 1 }} accessibilityLabel={d.open ? `${clock(d.start)} to ${clock(d.end)}` : "Closed"}>
              {d.open ? `${clock(d.start)} – ${clock(d.end)}` : "Closed"}
            </T>
            {d.open && <Button small kind="secondary" title={editing === i ? "Done" : "Change"} onPress={() => setEditing(editing === i ? null : i)} />}
            <Switch accessibilityLabel={`Open on ${DAYS[i]}`} value={d.open} onValueChange={(v) => set(i, { open: v })} trackColor={{ true: colors.accent, false: colors.line }} thumbColor={colors.white} />
          </View>
          {editing === i && d.open && (
            <View style={{ gap: 6 }}>
              <T v="caption" tone="ink2">From</T>
              <Chips>{TIMES.map((t) => <Chip key={t} label={clock(t)} on={d.start === t} onPress={() => set(i, { start: t, end: Math.max(d.end, t + 30) })} />)}</Chips>
              <T v="caption" tone="ink2">Until</T>
              <Chips>{TIMES.filter((t) => t > d.start).map((t) => <Chip key={t} label={clock(t)} on={d.end === t} onPress={() => set(i, { end: t })} />)}</Chips>
            </View>
          )}
        </View>
      ))}
    </List>
  );
}
