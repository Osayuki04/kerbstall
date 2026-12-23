import { useMutation, useQuery } from "@tanstack/react-query";
import * as Print from "expo-print";
import { useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { Alert, View } from "react-native";
import { Mail, Share as ShareIcon, Smartphone } from "lucide-react-native";
import { money } from "@plug/api-client";
import { Async, Button, Divider, Header, IconButton, ListSkeleton, Screen, SumRow, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useSession } from "@/stores/session";

type Order = Schemas["OrderViewsOrderView"];

const stamp = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Europe/London" }) : "";

/** C30 Receipt: what was bought and paid, who it was sent to, and a PDF to keep or share. */
export default function Receipt() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useSession((s) => s.me);
  const q = useQuery({ queryKey: ["order", id], queryFn: () => unwrap(api.GET("/v1/orders/{id}", { params: { path: { id } } })) });

  const pdf = useMutation({
    mutationFn: async (o: Order) => {
      const { uri } = await Print.printToFileAsync({ html: receiptHtml(o), width: 420, height: 595 });
      await Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: `Receipt ${o.code ?? ""}` });
    },
    onError: () => Alert.alert("PDF not made", "Try again in a moment."),
  });

  return (
    <Screen>
      <Async q={q} skeleton={<><Header title="Receipt" /><ListSkeleton rows={4} /></>}>
        {(o) => {
          const paid = o.paymentStatus === "paid" || o.paymentStatus === "refunded";
          return (
            <>
              <Header title="Receipt" right={<IconButton icon={ShareIcon} label="Share receipt" onPress={() => pdf.mutate(o)} />} />
              <View style={{ alignItems: "center", gap: 4 }}>
                <T v="title" tone="accent" style={{ fontFamily: "Geist_700Bold" }}>plug</T>
                <T v="heading" center>Receipt from {o.business?.name}</T>
                <T v="caption" tone="ink3">Order {o.code} · {stamp(o.paidAt ?? o.createdAt)}</T>
              </View>
              <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 16 }}>
                {o.lines?.map((l, i) => (
                  <View key={i}>
                    <SumRow label={`${l.qty} × ${l.name}`} value={money(l.total, o.currency)} />
                    {l.addons?.length ? <T v="small" tone="ink2" style={{ marginTop: -4, marginBottom: 6 }}>{l.addons.join(", ")}</T> : null}
                  </View>
                ))}
                {o.deliveryFee ? <SumRow label="Delivery" value={money(o.deliveryFee, o.currency)} /> : null}
                {o.discount ? <SumRow label="Discount" value={`-${money(o.discount, o.currency)}`} /> : null}
                <Divider space={8} />
                <SumRow strong label={paid ? "Total paid" : "Total"} value={money(o.total, o.currency)} />
                <SumRow label="Status" value={o.paymentStatus === "refunded" ? "Refunded" : o.paymentStatus === "pay_on_collection" ? "Pay when you collect" : paid ? "Paid" : "Not paid"} />
              </View>
              <View style={{ gap: 8 }}>
                {me?.email && (
                  <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                    <Mail size={16} color={colors.ink2} strokeWidth={1.75} />
                    <T v="small" tone="ink2">Sent to {me.email}</T>
                  </View>
                )}
                {me?.phone && (
                  <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                    <Smartphone size={16} color={colors.ink2} strokeWidth={1.75} />
                    <T v="small" tone="ink2">Text receipt sent to {me.phone}</T>
                  </View>
                )}
              </View>
              <Button title="Download PDF" kind="secondary" loading={pdf.isPending} onPress={() => pdf.mutate(o)} />
            </>
          );
        }}
      </Async>
    </Screen>
  );
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function receiptHtml(o: Order): string {
  const row = (a: string, b: string, strong = false) =>
    `<tr${strong ? ' class="strong"' : ""}><td>${esc(a)}</td><td class="r">${esc(b)}</td></tr>`;
  const lines = (o.lines ?? [])
    .map((l) => row(`${l.qty} × ${l.name}${l.addons?.length ? ` (${l.addons.join(", ")})` : ""}`, money(l.total, o.currency)))
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#0B0B0B;padding:28px;font-size:12px}
    h1{color:#0B0B0B;letter-spacing:-0.5px;font-size:22px;margin:0 0 6px} h2{font-size:15px;margin:0 0 2px} .muted{color:#4F4F4D}
    table{width:100%;border-collapse:collapse;margin-top:18px;background:#F4F4F3;border-radius:10px}
    td{padding:7px 12px} .r{text-align:right} tr.strong td{font-weight:700;border-top:1px solid #E4E4E2}
  </style></head><body>
    <h1>plug</h1><h2>Receipt from ${esc(o.business?.name)}</h2>
    <div class="muted">Order ${esc(o.code)} · ${esc(stamp(o.paidAt ?? o.createdAt))}</div>
    <table>${lines}${o.deliveryFee ? row("Delivery", money(o.deliveryFee, o.currency)) : ""}${o.discount ? row("Discount", `-${money(o.discount, o.currency)}`) : ""}
    ${row(o.paymentStatus === "paid" ? "Total paid" : "Total", money(o.total, o.currency), true)}</table>
    <p class="muted">Questions about this order? Message ${esc(o.business?.name)} in the Kerbstall app.</p>
  </body></html>`;
}
