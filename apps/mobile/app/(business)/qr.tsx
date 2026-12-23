import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { errorText } from "@/components/biz";
import { Async, Button, Card, Chip, Chips, Header, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { printImage, shareImage } from "@/lib/share";

const FORMAT_LABEL: Record<string, string> = { sticker: "Mirror sticker", a5: "A5 poster", a4: "A4 poster" };

/** B29 QR code: the business's code, and a sticker or poster to download or print. Scans are counted as a "qr" story link. */
export default function Qr() {
  const { id, p, business } = useBiz();
  const [format, setFormat] = useState("a5");
  const qr = useQuery({ queryKey: ["qr", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/qr", { params: p() })) });
  const poster = () => (qr.data?.posterUrls as unknown as Record<string, string> | undefined)?.[format] ?? "";
  const download = useMutation({ mutationFn: () => shareImage(poster(), `${business?.slug ?? "plug"}-${format}`, qr.data?.url) });
  const print = useMutation({ mutationFn: () => printImage(poster()) });
  const failed = download.error ?? print.error;

  return (
    <Screen>
      <Header title="QR code" />
      <Async q={qr}>
        {(q) => (
          <View style={{ gap: 16 }}>
            <Card style={{ alignItems: "center", gap: 14, paddingVertical: 24 }}>
              <T v="bodyStrong" tone="accent">plug</T>
              <T v="title" style={{ textAlign: "center" }}>{q.heading}</T>
              <View accessible accessibilityRole="image" accessibilityLabel={`QR code for ${q.linkLabel}`}>
                <QRCode value={q.url ?? ""} size={180} color={colors.ink} backgroundColor={colors.white} ecl="M" />
              </View>
              <View style={{ alignItems: "center", gap: 2 }}>
                <T v="small">{q.caption}</T>
                <T v="caption" tone="ink3">{q.linkLabel}</T>
              </View>
            </Card>
            <Chips>{(q.formats ?? []).map((f) => <Chip key={f} label={FORMAT_LABEL[f] ?? f} on={format === f} onPress={() => setFormat(f)} />)}</Chips>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Button kind="secondary" title="Download" style={{ flex: 1 }} loading={download.isPending} onPress={() => download.mutate()} />
              <Button title="Print" style={{ flex: 1 }} loading={print.isPending} onPress={() => print.mutate()} />
            </View>
            {failed && <T v="small" tone="danger" accessibilityRole="alert">{errorText(failed)}</T>}
            <T v="caption" tone="ink3">Put the sticker on your mirror or counter. Every scan is counted under Story links.</T>
          </View>
        )}
      </Async>
    </Screen>
  );
}
