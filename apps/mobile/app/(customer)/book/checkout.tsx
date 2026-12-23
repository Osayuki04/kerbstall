import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Info, Lock, Wallet } from "lucide-react-native";
import { ApiError, money, when } from "@plug/api-client";
import { Button, Card, ErrorView, Field, Header, Note, Photo, Screen, Skeleton, SumRow, T, Ticket, Toggle, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { pay, returnUrl } from "@/lib/pay";
import { useStripeSafe } from "@/lib/useStripeSafe";
import { useBookingDraft } from "@/stores/booking";

/** C12 Checkout: summary, price breakdown, deposit now and balance later, a code, then pay. */
export default function Checkout() {
  const d = useBookingDraft();
  const stripe = useStripeSafe();
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<string>();
  const [payInPerson, setPayInPerson] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const profile = useQuery({ queryKey: ["business", d.businessSlug], queryFn: () => unwrap(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: d.businessSlug! } } })), enabled: !!d.businessSlug });
  const quote = useQuery({
    queryKey: ["quote", d.serviceId, d.addonIds, applied, payInPerson],
    queryFn: () => unwrap(api.POST("/v1/bookings/quote", { body: { businessId: d.businessId!, serviceId: d.serviceId!, addonIds: d.addonIds, discountCode: applied, payInPerson } })),
    placeholderData: keepPreviousData,
    retry: false,
  });
  const service = profile.data?.services?.flatMap((g) => g.services ?? []).find((s) => s.id === d.serviceId);
  const addons = service?.addons?.filter((a) => d.addonIds.includes(a.id!)) ?? [];
  const policies = profile.data?.policies;

  const book = useMutation({
    mutationFn: async () => {
      setError(null);
      const r = await unwrap(
        api.POST("/v1/bookings", {
          body: { businessId: d.businessId!, serviceId: d.serviceId!, staffId: d.staffId, start: d.start!, addonIds: d.addonIds, discountCode: applied, notes: notes.trim() || undefined, payInPerson, source: "marketplace", returnUrl: returnUrl() },
        }),
      );
      if (r.payment) {
        const result = await pay(r.payment, stripe);
        if (result === "failed") throw new Error("Your payment did not go through. The time is held for 10 minutes, so you can try again from Bookings.");
        if (result === "cancelled") return { id: r.booking!.id!, cancelled: true };
      }
      return { id: r.booking!.id!, cancelled: false };
    },
    onSuccess: ({ id, cancelled }) => router.replace({ pathname: cancelled ? "/(customer)/booking/[id]" : "/(customer)/book/confirmed", params: { id } }),
    onError: (e) => {
      if (e instanceof ApiError && e.code === "slot-taken") {
        d.set({ start: undefined });
        setError("Someone just took that time. Pick another.");
        router.back();
      } else setError(e instanceof Error ? e.message : "Your booking did not go through.");
    },
  });

  const q = quote.data;
  const later = (q?.total ?? 0) - (q?.dueNow ?? 0);
  const isDeposit = !!q?.deposit && q.dueNow === q.deposit && later > 0;
  const action = q?.dueNow ? "Pay" : "Confirm";
  const codeRejected = quote.isError && !!applied;

  return (
    <Screen
      footer={
        <Ticket
          testID="pay"
          label={q?.dueNow ? (isDeposit ? "Deposit now" : "Total now") : "Nothing to pay now"}
          total={q ? money(q.dueNow ?? 0, q.currency) : "…"}
          action={action}
          onPress={() => book.mutate()}
          loading={book.isPending}
          disabled={!q || codeRejected || !d.start}
        />
      }
    >
      <Header title="Review and book" />
      <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
        <Photo uri={d.photo} height={76} radius={10} style={{ width: 76 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <T v="heading">{d.serviceName}</T>
          <T v="small" tone="ink2">{d.businessName}</T>
          <T v="smallStrong" num>{when(d.start, d.timezone)}</T>
        </View>
      </View>

      {quote.isLoading ? (
        <View style={{ gap: 8 }}><Skeleton h={18} /><Skeleton h={18} /><Skeleton h={22} /></View>
      ) : quote.isError && !applied ? (
        <ErrorView retry={() => quote.refetch()} />
      ) : q ? (
        <View>
          <SumRow label={d.serviceName ?? "Service"} value={money(service?.price ?? q.price, q.currency)} />
          {addons.map((a) => <SumRow key={a.id} label={a.name ?? ""} value={money(a.price, q.currency)} />)}
          {q.discount ? <SumRow label={q.discountLabel ?? "Discount"} value={`-${money(q.discount, q.currency)}`} /> : null}
          <SumRow strong label={isDeposit ? "Deposit to pay now" : "Pay now"} value={money(q.dueNow, q.currency)} />
          {later > 0 && <SumRow label="Pay at the appointment" value={money(later, q.currency)} />}
        </View>
      ) : null}

      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
        <View style={{ flex: 1 }}>
          <Field label="Code" value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" placeholder="Add a code" editable={!applied} error={codeRejected ? "That code does not work for this booking." : null} />
        </View>
        <Button
          title={applied ? "Remove" : "Apply"}
          kind="secondary"
          disabled={!applied && !code.trim()}
          onPress={() => {
            if (applied) { setApplied(undefined); setCode(""); }
            else setApplied(code.trim());
          }}
          style={{ height: 50, marginBottom: codeRejected ? 22 : 0 }}
        />
      </View>

      {policies?.cashAccepted && <Toggle label="Pay in person" sub="Pay the business on the day instead" value={payInPerson} onChange={setPayInPerson} />}
      {!payInPerson && (
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Wallet size={20} color={colors.ink} strokeWidth={1.6} />
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">Card, Apple Pay, Google Pay or bank</T>
            <T v="caption" tone="ink2">You choose on the next screen</T>
          </View>
        </Card>
      )}
      <Field label={`Anything ${d.businessName ?? "they"} should know? (optional)`} value={notes} onChangeText={setNotes} multiline maxLength={500} style={{ minHeight: 88, textAlignVertical: "top", paddingTop: 14 }} />
      <Note icon={Info}>
        {policies?.freeCancelHours ? `Free cancellation until ${policies.freeCancelHours} hours before. After that the deposit is not refunded.` : "Deposits are not refunded."}
      </Note>
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
        <Lock size={13} color={colors.ink2} strokeWidth={1.6} />
        <T v="caption" tone="ink2">Secure payment. Your time is held while you pay.</T>
      </View>
      {error && <T v="small" tone="danger" accessibilityRole="alert">{error}</T>}
    </Screen>
  );
}
