import { Image, View } from "react-native";
import { time, when } from "@plug/api-client";
import { T, colors } from "@/components/ui";
import type { Schemas } from "@/lib/api";

export type Message = Schemas["InboxServiceMessageView"];
export type Attachment = { url?: string; contentType?: string };

export const dayOf = (m?: Message) => m?.createdAt?.slice(0, 10);

export function Bubble({ m, showTime }: { m: Message; showTime: boolean }) {
  const files = (m.attachments ?? []) as unknown as Attachment[];
  const system = m.sender === "system";
  return (
    <View style={{ gap: 4 }}>
      {showTime && <T v="caption" tone="ink3" center style={{ marginVertical: 8 }}>{when(m.createdAt)}</T>}
      {system ? (
        <T v="small" tone="ink2" center>{m.body}</T>
      ) : (
        <View style={{ alignSelf: m.mine ? "flex-end" : "flex-start", maxWidth: "80%", gap: 4 }}>
          {files.map((f) => f.url && <Image key={f.url} source={{ uri: f.url }} accessibilityLabel="Photo" style={{ width: 200, height: 200, borderRadius: 14, backgroundColor: colors.surface }} />)}
          {m.body && (
            <View style={{ backgroundColor: m.mine ? colors.accent : colors.white, borderWidth: m.mine ? 0 : 1, borderColor: colors.line, borderRadius: 16, borderBottomRightRadius: m.mine ? 4 : 16, borderBottomLeftRadius: m.mine ? 16 : 4, paddingHorizontal: 14, paddingVertical: 10 }}>
              <T tone={m.mine ? "white" : "ink"}>{m.body}</T>
            </View>
          )}
          <T v="caption" tone="ink3" style={{ alignSelf: m.mine ? "flex-end" : "flex-start" }}>
            {time(m.createdAt)}{m.mine && m.deliveryStatus === "read" ? " · Read" : ""}
          </T>
        </View>
      )}
    </View>
  );
}
