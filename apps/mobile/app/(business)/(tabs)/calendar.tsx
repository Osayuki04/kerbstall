import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react-native";
import { errorText, TabTitle } from "@/components/biz";
import { Button, Chip, Chips, ErrorView, Field, IconButton, ListSkeleton, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { addDays, at, clock, dayTitle, minutesOf, mondayOf, todayIn } from "@/lib/tz";

const START = 7 * 60;
const END = 22 * 60;
const PX = 1.1; // pixels per minute

/** B12 Calendar: a week strip and the day as a timeline, with blocked time. Staff can be filtered on teams. */
export default function Calendar() {
  const { block } = useLocalSearchParams<{ block?: string }>();
  const qc = useQueryClient();
  const { id, p, timezone, staffId, can } = useBiz();
  const [day, setDay] = useState(() => todayIn(timezone));
  const [who, setWho] = useState<string | undefined>(undefined);
  const [blocking, setBlocking] = useState(false);
  useEffect(() => { if (block) setBlocking(true); }, [block]);

  const monday = mondayOf(day);
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday]);
  const from = at(day, 0, timezone);
  const to = at(addDays(day, 1), 0, timezone);
  const everyone = can("all_bookings");
  const staffFilter = everyone ? who : staffId;

  const staff = useQuery({ queryKey: ["staff", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/staff", { params: p() })), enabled: everyone });
  const cal = useQuery({
    queryKey: ["calendar", id, day, staffFilter],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/calendar", { params: { ...p(), query: { from, to, staffId: staffFilter } } })),
  });
  const off = useQuery({
    queryKey: ["time-off", id, day, staffFilter],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/time-off", { params: { ...p(), query: { from, to, staffId: staffFilter } } })),
  });
  const unblock = useMutation({
    mutationFn: (timeOffId: string) => api.DELETE("/v1/business/{businessId}/time-off/{timeOffId}", { params: p({ timeOffId }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["time-off", id] }),
  });

  const nowMin = day === todayIn(timezone) ? minutesOf(new Date().toISOString(), timezone) : null;
  const hours = Array.from({ length: (END - START) / 60 + 1 }, (_, i) => START + i * 60);
  const team = (staff.data ?? []).filter((s) => s.active !== false);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: 20, gap: 12 }}>
        <TabTitle title="Calendar" sub={new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}
          right={<IconButton icon={Plus} label="Add a booking" onPress={() => router.push({ pathname: "/(business)/add-booking", params: { date: day } })} />} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <IconButton icon={ChevronLeft} label="Previous week" size={36} onPress={() => setDay(addDays(day, -7))} />
          {week.map((d) => {
            const on = d === day;
            const label = new Date(`${d}T12:00:00Z`);
            return (
              <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={dayTitle(d)} onPress={() => setDay(d)}
                style={{ flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 12, backgroundColor: on ? colors.ink : "transparent" }}>
                <T v="caption" tone={on ? "white" : "ink3"}>{label.toLocaleDateString("en-GB", { weekday: "narrow", timeZone: "UTC" })}</T>
                <T v="bodyStrong" tone={on ? "white" : "ink"}>{label.getUTCDate()}</T>
              </Pressable>
            );
          })}
          <IconButton icon={ChevronRight} label="Next week" size={36} onPress={() => setDay(addDays(day, 7))} />
        </View>
        {everyone && team.length > 1 && (
          <Chips>
            <Chip label="Everyone" on={!who} onPress={() => setWho(undefined)} />
            {team.map((s) => <Chip key={s.id} label={s.displayName ?? ""} on={who === s.id} onPress={() => setWho(s.id)} />)}
          </Chips>
        )}
      </View>

      {cal.isLoading ? <View style={{ padding: 20 }}><ListSkeleton /></View> : cal.isError ? <ErrorView retry={() => void cal.refetch()} /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, paddingTop: 12 }}>
          <View style={{ height: (END - START) * PX + 20 }}>
            {hours.map((h) => (
              <View key={h} style={{ position: "absolute", top: (h - START) * PX, left: 0, right: 0, flexDirection: "row", alignItems: "center", gap: 8 }}>
                <T v="caption" tone="ink3" style={{ width: 40 }}>{clock(h)}</T>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
              </View>
            ))}
            {(off.data ?? []).map((t) => {
              const s = Math.max(START, minutesOf(t.start!, timezone));
              const e = Math.min(END, t.end! >= to ? END : minutesOf(t.end!, timezone));
              return (
                <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`Blocked ${clock(s)} to ${clock(e)}. Tap to remove.`}
                  onPress={() => Alert.alert("Remove blocked time?", t.reason ?? undefined, [{ text: "Keep", style: "cancel" }, { text: "Remove", style: "destructive", onPress: () => unblock.mutate(t.id!) }])}
                  style={{ position: "absolute", top: (s - START) * PX, left: 48, right: 0, height: Math.max(22, (e - s) * PX), borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderStyle: "dashed", padding: 8 }}>
                  <T v="caption" tone="ink2">Blocked{t.reason ? ` · ${t.reason}` : ""}</T>
                </Pressable>
              );
            })}
            {(cal.data ?? []).filter((b) => b.status !== "cancelled").map((b) => {
              const s = minutesOf(b.start!, timezone);
              const e = minutesOf(b.end!, timezone) || END;
              const pending = b.status === "pending_payment" || b.status === "held";
              return (
                <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`${clock(s)}, ${b.customer?.name}, ${b.service?.name}`}
                  onPress={() => router.push({ pathname: "/(business)/appointment/[id]", params: { id: b.id! } })}
                  style={{ position: "absolute", top: (Math.max(START, s) - START) * PX, left: 48, right: 0, height: Math.max(36, (e - s) * PX - 2), borderRadius: 10, backgroundColor: pending ? colors.warningTint : colors.surface, borderLeftWidth: 3, borderLeftColor: pending ? colors.warning : colors.accent, padding: 8 }}>
                  <T v="small" style={{ fontFamily: "Geist_600SemiBold" }} lines={1}>{b.customer?.name} · {b.service?.name}</T>
                  <T v="caption" tone="ink2" lines={1}>{clock(s)} to {clock(e)}{b.staff?.name && everyone ? ` · ${b.staff.name}` : ""}{pending ? " · awaiting payment" : ""}</T>
                </Pressable>
              );
            })}
            {nowMin !== null && nowMin >= START && nowMin <= END && (
              <View accessible={false} style={{ position: "absolute", top: (nowMin - START) * PX, left: 44, right: 0, height: 2, backgroundColor: colors.accent }} />
            )}
          </View>
          <Button title="Block time" kind="secondary" onPress={() => setBlocking(true)} style={{ marginTop: 8 }} />
        </ScrollView>
      )}

      <BlockTime visible={blocking} day={day} staffId={staffFilter ?? staffId} onClose={() => setBlocking(false)} />
    </SafeAreaView>
  );
}

function BlockTime({ visible, day, staffId, onClose }: { visible: boolean; day: string; staffId?: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { id, p, timezone } = useBiz();
  const [start, setStart] = useState(12 * 60);
  const [length, setLength] = useState(60);
  const [allDay, setAllDay] = useState(false);
  const [reason, setReason] = useState("");
  const save = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/time-off", { params: p(), body: {
      staffId: staffId!,
      start: at(day, allDay ? 0 : start, timezone),
      end: allDay ? at(addDays(day, 1), 0, timezone) : at(day, start + length, timezone),
      reason: reason.trim() || undefined,
    } })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["time-off", id] }); setReason(""); onClose(); },
  });
  const starts = Array.from({ length: (END - START) / 30 }, (_, i) => START + i * 30);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: 20, gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T v="title">Block time</T>
          <IconButton icon={X} label="Close" onPress={onClose} />
        </View>
        <T tone="ink2">{dayTitle(day)}. Clients can't book while it's blocked.</T>
        <Chips>
          <Chip label="Part of the day" on={!allDay} onPress={() => setAllDay(false)} />
          <Chip label="All day" on={allDay} onPress={() => setAllDay(true)} />
        </Chips>
        {!allDay && (
          <>
            <T v="small" tone="ink2">From</T>
            <Chips>{starts.map((m) => <Chip key={m} label={clock(m)} on={start === m} onPress={() => setStart(m)} />)}</Chips>
            <T v="small" tone="ink2">For</T>
            <Chips>{[30, 60, 90, 120, 180, 240].map((m) => <Chip key={m} label={m < 60 ? `${m} mins` : `${m / 60} hr${m > 60 ? "s" : ""}`} on={length === m} onPress={() => setLength(m)} />)}</Chips>
          </>
        )}
        <Field label="Reason (only you see this)" value={reason} onChangeText={setReason} placeholder="Lunch, school run" maxLength={80} />
        <View style={{ flex: 1 }} />
        {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
        <Button testID="save-block" title="Block it" disabled={!staffId} loading={save.isPending} onPress={() => save.mutate()} />
      </SafeAreaView>
    </Modal>
  );
}
