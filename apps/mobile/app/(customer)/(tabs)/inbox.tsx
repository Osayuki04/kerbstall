import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { View } from "react-native";
import { MessageCircle } from "lucide-react-native";
import { time } from "@plug/api-client";
import { Async, Avatar, Badge, Empty, Header, List, Row, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";

/** C16 Inbox: conversations with businesses. */
export default function InboxTab() {
  const q = useQuery({ queryKey: ["my-conversations"], queryFn: () => unwrap(api.GET("/v1/conversations")), refetchInterval: 20_000 });
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <Header title="Inbox" back={false} large />
      <Async q={q} empty={(l) => (l.length ? null : <Empty icon={MessageCircle} title="No messages yet" body="Message a business from their page and the chat shows here." />)}>
        {(list) => (
          <List>
            {list.map((c) => (
              <Row
                key={c.id}
                left={<Avatar name={c.business?.name} src={c.business?.logoUrl} />}
                title={<View style={{ flexDirection: "row", justifyContent: "space-between" }}><T v="bodyStrong" lines={1} style={{ flex: 1 }}>{c.business?.name}</T><T v="caption" tone="ink3">{time(c.lastMessageAt)}</T></View>}
                sub={c.preview}
                right={c.unread ? <Badge label={String(c.unread)} /> : undefined}
                onPress={() => router.push({ pathname: "/chat/[id]", params: { id: c.id!, title: c.business?.name ?? "" } })}
              />
            ))}
          </List>
        )}
      </Async>
    </Screen>
  );
}
