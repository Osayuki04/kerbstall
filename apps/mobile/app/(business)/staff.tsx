import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, View } from "react-native";
import { ChevronRight, X } from "lucide-react-native";
import { toE164 } from "@plug/api-client";
import { TabTitle, errorText } from "@/components/biz";
import { WeekHours, closedWeek, fromShifts, toRows, validWeek } from "@/components/WeekHours";
import { Async, Avatar, Badge, Button, Card, Chip, Chips, Field, Header, IconButton, Screen, T, Toggle, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Staff = Schemas["StaffServiceStaffView"];
type Perm = "own_calendar" | "all_bookings" | "payouts" | "edit_services";
const PERMS: { key: Perm; label: string; sub: string }[] = [
  { key: "own_calendar", label: "Own calendar", sub: "Their own bookings and clients" },
  { key: "all_bookings", label: "See all bookings", sub: "Everyone's calendar, orders and inbox" },
  { key: "payouts", label: "Payouts", sub: "Money, refunds and the payout account" },
  { key: "edit_services", label: "Edit services", sub: "Services, prices, products and drops" },
];

/** B41 Team: everyone on the team, what they can do, their services and hours, and invites. */
export default function Team() {
  const { id, p } = useBiz();
  const staff = useQuery({ queryKey: ["staff", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/staff", { params: p() })) });
  const [open, setOpen] = useState<Staff | null>(null);
  const [inviting, setInviting] = useState(false);

  return (
    <Screen>
      <Header />
      <TabTitle title="Team" onAdd={() => setInviting(true)} addLabel="Invite someone" />
      <Async q={staff}>
        {(d) => (
          <Card style={{ paddingVertical: 4 }}>
            {d.map((s, i) => (
              <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={`${s.displayName}, ${s.title ?? s.role}`} disabled={s.role === "owner"} onPress={() => setOpen(s)}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line, opacity: s.active === false ? 0.5 : 1 }}>
                <Avatar name={s.displayName} size={44} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                    <T v="bodyStrong">{s.displayName}</T>
                    {s.invitePending && <Badge kind="neutral" label="Invited" />}
                    {s.active === false && <Badge kind="neutral" label="Off the team" />}
                  </View>
                  <T v="caption" tone="ink2" lines={1}>{[s.role === "owner" ? "Owner" : s.title, s.accessLabel].filter(Boolean).join(" · ")}</T>
                </View>
                {s.role !== "owner" && <ChevronRight size={18} color={colors.ink3} strokeWidth={1.75} />}
              </Pressable>
            ))}
          </Card>
        )}
      </Async>
      {(inviting || (staff.data?.length ?? 0) <= 1) && <Invite onDone={() => setInviting(false)} />}
      <MemberSheet s={open} onClose={() => setOpen(null)} />
    </Screen>
  );
}

function PermChips({ value, onChange }: { value: Record<Perm, boolean>; onChange: (v: Record<Perm, boolean>) => void }) {
  return <Chips>{PERMS.map((x) => <Chip key={x.key} label={x.label} on={value[x.key]} onPress={() => onChange({ ...value, [x.key]: !value[x.key] })} />)}</Chips>;
}

const defaultPerms = (): Record<Perm, boolean> => ({ own_calendar: true, all_bookings: false, payouts: false, edit_services: false });

function Invite({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const { id, p, business } = useBiz();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [title, setTitle] = useState("");
  const [perms, setPerms] = useState(defaultPerms);
  const isEmail = contact.includes("@");
  const phone = isEmail ? null : toE164(contact, business?.country ?? "GB");
  const ok = !!name.trim() && (isEmail ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim()) : !!phone);
  const send = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/staff", { params: p(), body: {
      displayName: name.trim(), title: title.trim() || undefined, email: isEmail ? contact.trim() : undefined, phone: phone ?? undefined, permissions: perms as never, role: "staff",
    } })),
    onSuccess: (s) => { void qc.invalidateQueries({ queryKey: ["staff", id] }); setName(""); setContact(""); setTitle(""); setPerms(defaultPerms()); onDone(); Alert.alert("Invite sent", `${s.displayName} gets a link to join. They show as invited until they accept.`); },
  });
  return (
    <Card>
      <T v="heading">Invite someone</T>
      <Field label="Name" value={name} onChangeText={setName} placeholder="Leon Brooks" />
      <Field label="Email or phone" value={contact} onChangeText={setContact} autoCapitalize="none" keyboardType="email-address"
        error={contact && !isEmail && !phone ? "Enter an email address or a full mobile number." : null} />
      <Field label="Job title" value={title} onChangeText={setTitle} placeholder="Stylist" />
      <T v="small" tone="ink2">What can they do?</T>
      <PermChips value={perms} onChange={setPerms} />
      {send.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(send.error)}</T>}
      <Button title="Send invite" disabled={!ok} loading={send.isPending} onPress={() => send.mutate()} />
    </Card>
  );
}

function MemberSheet({ s, onClose }: { s: Staff | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { id, p, food } = useBiz();
  const [title, setTitle] = useState("");
  const [perms, setPerms] = useState(defaultPerms);
  const [services, setServices] = useState<string[]>([]);
  const [locationId, setLocationId] = useState<string | undefined>();
  const [ownHours, setOwnHours] = useState(false);
  const [days, setDays] = useState(closedWeek);
  const serviceList = useQuery({ queryKey: ["services", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/services", { params: p() })), enabled: !!s && !food });
  const locations = useQuery({ queryKey: ["locations", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/locations", { params: p() })), enabled: !!s });
  const hours = useQuery({ queryKey: ["staff-hours", id, s?.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/staff/{staffId}/hours", { params: p({ staffId: s!.id! }) })), enabled: !!s });
  useEffect(() => {
    if (!s) return;
    setTitle(s.title ?? ""); setPerms({ ...defaultPerms(), ...((s.permissions ?? {}) as Record<Perm, boolean>) }); setServices(s.services ?? []); setLocationId(s.locationId);
  }, [s]);
  useEffect(() => { if (hours.data) { setOwnHours(hours.data.length > 0); setDays(hours.data.length ? fromShifts(hours.data) : closedWeek()); } }, [hours.data]);

  const done = () => { void qc.invalidateQueries({ queryKey: ["staff", id] }); void qc.invalidateQueries({ queryKey: ["staff-hours", id] }); onClose(); };
  const save = useMutation({
    mutationFn: async () => {
      await unwrap(api.PATCH("/v1/business/{businessId}/staff/{staffId}", { params: p({ staffId: s!.id! }), body: { title: title.trim(), permissions: perms as never, services, locationId } }));
      await unwrap(api.PUT("/v1/business/{businessId}/staff/{staffId}/hours", { params: p({ staffId: s!.id! }), body: ownHours ? toRows(days) : [] }));
    },
    onSuccess: done,
  });
  const active = useMutation({
    mutationFn: (v: boolean) => unwrap(api.PATCH("/v1/business/{businessId}/staff/{staffId}", { params: p({ staffId: s!.id! }), body: { active: v } })),
    onSuccess: done,
  });

  return (
    <Modal visible={!!s} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <T v="heading">{s?.displayName}</T>
          <IconButton icon={X} label="Close" onPress={onClose} />
        </View>
        <Field label="Job title" value={title} onChangeText={setTitle} />
        <T v="small" tone="ink2">What can they do?</T>
        {PERMS.map((x) => <Toggle key={x.key} label={x.label} sub={x.sub} value={perms[x.key]} onChange={(v) => setPerms({ ...perms, [x.key]: v })} />)}
        {!food && (serviceList.data?.length ?? 0) > 0 && (
          <>
            <T v="small" tone="ink2">Services they do</T>
            <Chips>{serviceList.data!.filter((x) => x.active !== false).map((x) => <Chip key={x.id} label={x.name ?? ""} on={services.includes(x.id!)} onPress={() => setServices(services.includes(x.id!) ? services.filter((y) => y !== x.id) : [...services, x.id!])} />)}</Chips>
          </>
        )}
        {(locations.data?.length ?? 0) > 1 && (
          <>
            <T v="small" tone="ink2">Works at</T>
            <Chips>{locations.data!.map((l) => <Chip key={l.id} label={l.name ?? ""} on={(locationId ?? locations.data!.find((x) => x.main)?.id) === l.id} onPress={() => setLocationId(l.id)} />)}</Chips>
          </>
        )}
        <Toggle label="Own working hours" sub={ownHours ? "Clients can only book them in these hours" : "Works whenever you're open"} value={ownHours} onChange={setOwnHours} />
        {ownHours && <WeekHours value={days} onChange={setDays} />}
        {(save.isError || active.isError) && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error ?? active.error)}</T>}
        <Button title="Save" disabled={ownHours && !validWeek(days)} loading={save.isPending} onPress={() => save.mutate()} />
        {s?.active === false
          ? <Button kind="secondary" title="Bring back onto the team" loading={active.isPending} onPress={() => active.mutate(true)} />
          : <Button kind="danger" title="Remove from team" loading={active.isPending} onPress={() => Alert.alert(`Remove ${s?.displayName}?`, "They can't sign in or take bookings. Their past bookings stay.", [{ text: "Cancel", style: "cancel" }, { text: "Remove", style: "destructive", onPress: () => active.mutate(false) }])} />}
      </ScrollView>
    </Modal>
  );
}
