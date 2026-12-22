import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Image, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ImagePlus, Send } from "lucide-react-native";
import { time, when } from "@plug/api-client";
import { Avatar, ErrorView, Header, ListSkeleton, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { pickAndUpload } from "@/lib/upload";

type Message = Schemas["InboxServiceMessageView"];
type Attachment = { url?: string; contentType?: string };

/** C17 Chat with a business. Newest at the bottom; scroll up for older messages. Polls while open. */
export default function Chat() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const key = ["chat", id];

  const q = useInfiniteQuery({
    queryKey: key,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => unwrap(api.GET("/v1/conversations/{id}", { params: { path: { id }, query: { before: pageParam, limit: 40 } } })),
    getNextPageParam: (p) => p.nextBefore ?? undefined,
    refetchInterval: 8000,
  });
  const conversation = q.data?.pages[0]?.conversation;
  // Pages come newest first; the inverted list wants newest first too.
  const messages = useMemo(() => q.data?.pages.flatMap((p) => [...(p.messages ?? [])].reverse()) ?? [], [q.data]);

  // Opening the thread marks it read on the server; refresh the tab badge once it has loaded.
  const loaded = !!q.data;
  useEffect(() => {
    if (loaded) void qc.invalidateQueries({ queryKey: ["badges"] });
  }, [loaded, qc]);

  const send = useMutation({
    mutationFn: (body: { body?: string; attachments?: Attachment[] }) =>
      unwrap(api.POST("/v1/conversations/{id}/messages", { params: { path: { id } }, body: body as Schemas["MessagingControllerSendRequest"] })),
    onSuccess: () => { setText(""); setError(null); void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: ["my-conversations"] }); },
    onError: (e) => setError(e instanceof Error ? e.message : "Not sent. Try again."),
  });
  const photo = useMutation({
    mutationFn: async () => {
      const f = await pickAndUpload("message_attachment");
      if (f) await send.mutateAsync({ attachments: [{ url: f.url, contentType: f.contentType }] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "The photo was not sent."),
  });

  const name = conversation?.business?.name ?? title ?? "Chat";
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <View style={{ paddingHorizontal: 20 }}>
        <Header
          title={name}
          right={conversation?.business?.slug ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name}`} onPress={() => router.push({ pathname: "/(customer)/business/[slug]", params: { slug: conversation.business!.slug! } })}>
              <Avatar name={name} src={conversation.business.logoUrl} size={36} />
            </Pressable>
          ) : undefined}
        />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {q.isLoading ? (
          <View style={{ padding: 20 }}><ListSkeleton rows={5} /></View>
        ) : q.isError ? (
          <ErrorView retry={() => q.refetch()} />
        ) : (
          <FlatList
            inverted
            data={messages}
            keyExtractor={(m) => m.id!}
            contentContainerStyle={{ padding: 16, gap: 8 }}
            onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
            renderItem={({ item, index }) => <Bubble m={item} showTime={index === messages.length - 1 || dayOf(messages[index + 1]) !== dayOf(item)} />}
            ListEmptyComponent={<View style={{ transform: [{ scaleY: -1 }], padding: 24 }}><T tone="ink2" center>Ask {name} anything. They usually reply here.</T></View>}
          />
        )}
        {error && <T v="small" tone="danger" style={{ paddingHorizontal: 16 }} accessibilityRole="alert">{error}</T>}
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.white }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Send a photo" onPress={() => photo.mutate()} disabled={photo.isPending} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <ImagePlus size={22} color={photo.isPending ? colors.ink3 : colors.ink} strokeWidth={1.75} />
          </Pressable>
          <TextInput
            testID="message"
            accessibilityLabel="Message"
            value={text}
            onChangeText={setText}
            placeholder="Message"
            placeholderTextColor={colors.ink3}
            multiline
            maxLength={2000}
            style={{ flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontFamily: "DMSans_400Regular", fontSize: 15, color: colors.ink, backgroundColor: colors.bg }}
          />
          <Pressable
            testID="send"
            accessibilityRole="button"
            accessibilityLabel="Send"
            disabled={!text.trim() || send.isPending}
            onPress={() => send.mutate({ body: text.trim() })}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? colors.green : colors.line, alignItems: "center", justifyContent: "center" }}
          >
            <Send size={20} color={colors.white} strokeWidth={1.75} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const dayOf = (m?: Message) => m?.createdAt?.slice(0, 10);

function Bubble({ m, showTime }: { m: Message; showTime: boolean }) {
  const files = (m.attachments ?? []) as unknown as Attachment[];
  const system = m.sender === "system";
  return (
    <View style={{ gap: 4 }}>
      {showTime && <T v="caption" tone="ink3" center style={{ marginVertical: 8 }}>{when(m.createdAt)}</T>}
      {system ? (
        <T v="small" tone="ink2" center>{m.body}</T>
      ) : (
        <View style={{ alignSelf: m.mine ? "flex-end" : "flex-start", maxWidth: "80%", gap: 4 }}>
          {files.map((f) => f.url && <Image key={f.url} source={{ uri: f.url }} accessibilityLabel="Photo" style={{ width: 200, height: 200, borderRadius: 14, backgroundColor: colors.cream }} />)}
          {m.body && (
            <View style={{ backgroundColor: m.mine ? colors.green : colors.white, borderWidth: m.mine ? 0 : 1, borderColor: colors.line, borderRadius: 16, borderBottomRightRadius: m.mine ? 4 : 16, borderBottomLeftRadius: m.mine ? 16 : 4, paddingHorizontal: 14, paddingVertical: 10 }}>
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
