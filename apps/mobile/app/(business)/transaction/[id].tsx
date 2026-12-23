import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { money, when } from "@plug/api-client";
import { errorText } from "@/components/biz";
import { Async, Badge, Button, Card, Field, Header, List, Row, Screen, Section, SumRow, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

/** B21 Payment details: amount, fee, what it was for, refunds so far, and a full or part refund. */
export default function Transaction() {
  const { id: paymentId } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { id, p, timezone, role } = useBiz();
  const q = useQuery({ queryKey: ["transaction", id, paymentId], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/transactions/{paymentId}", { params: p({ paymentId }) })) });
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const refund = useMutation({
    mutationFn: (minor: number) => unwrap(api.POST("/v1/business/{businessId}/payments/{paymentId}/refund", { params: p({ paymentId }), body: { amount: minor, reason: reason.trim() || undefined } })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["transaction", id, paymentId] }); void qc.invalidateQueries({ queryKey: ["transactions", id] }); void qc.invalidateQueries({ queryKey: ["money", id] }); setAmount(""); },
  });

  return (
    <Screen>
      <Header title="Payment" />
      <Async q={q}>
        {({ payment: pay, refunds }) => {
          const left = (pay?.amount ?? 0) - (pay?.refundedAmount ?? 0);
          const minor = Math.round(parseFloat(amount || "0") * 100);
          const ask = () => Alert.alert(`Refund ${money(minor, pay?.currency)}?`, "The money goes back to the client's card or account. This can't be undone.", [
            { text: "Cancel", style: "cancel" },
            { text: "Refund", style: "destructive", onPress: () => refund.mutate(minor) },
          ]);
          return (
            <>
              <View style={{ alignItems: "center", gap: 6, paddingVertical: 8 }}>
                <T v="display">{money(pay?.amount, pay?.currency)}</T>
                <Badge label={pay?.refundedAmount ? (left === 0 ? "Refunded" : "Part refunded") : pay?.status ?? ""} kind={pay?.status === "succeeded" && !pay.refundedAmount ? "positive" : "neutral"} />
              </View>
              <Card>
                <SumRow label="Date" value={when(pay?.createdAt, timezone)} />
                <SumRow label="For" value={(pay?.purpose ?? "").replace(/_/g, " ")} />
                <SumRow label="Paid by" value={(pay?.method ?? pay?.provider ?? "").replace(/_/g, " ")} />
                <SumRow label="Provider fee" value={money(pay?.fee, pay?.currency)} />
                <SumRow label="You receive" value={money((pay?.amount ?? 0) - (pay?.fee ?? 0) - (pay?.refundedAmount ?? 0), pay?.currency)} strong />
              </Card>
              {pay?.payableType && pay.payableId && (
                <List>
                  <Row title={pay.payableType === "appointment" ? "View booking" : pay.payableType === "order" ? "View order" : `View ${pay.payableType}`} chevron
                    onPress={() => pay.payableType === "appointment" ? router.push({ pathname: "/(business)/appointment/[id]", params: { id: pay.payableId! } })
                      : pay.payableType === "order" ? router.push({ pathname: "/(business)/order/[id]", params: { id: pay.payableId! } }) : undefined} />
                </List>
              )}
              {(refunds?.length ?? 0) > 0 && (
                <Section title="Refunds">
                  <List>{refunds!.map((r) => <Row key={r.id} title={money(r.amount, r.currency)} sub={`${when(r.createdAt, timezone)}${r.reason ? ` · ${r.reason}` : ""}`} right={r.status} />)}</List>
                </Section>
              )}
              {role !== "staff" && pay?.status === "succeeded" && left > 0 && (
                <Section title="Refund">
                  <Field label={`Amount (up to ${money(left, pay.currency)})`} value={amount} onChangeText={(v) => setAmount(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" placeholder={(left / 100).toFixed(2)} />
                  <Field label="Reason (optional)" value={reason} onChangeText={setReason} maxLength={200} />
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Button kind="secondary" title="Full amount" style={{ flex: 1 }} onPress={() => setAmount((left / 100).toFixed(2))} />
                    <Button kind="danger" title="Refund" style={{ flex: 1 }} disabled={minor <= 0 || minor > left} loading={refund.isPending} onPress={ask} />
                  </View>
                  {refund.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(refund.error)}</T>}
                </Section>
              )}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
