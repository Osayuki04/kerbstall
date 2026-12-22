import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Archive, ImagePlus, Send, Sparkles, UserRound } from "lucide-react-native";
import { Bubble, dayOf, type Attachment } from "@/components/chat";
import { errorText } from "@/components/biz";
import { Chip, ErrorView, Header, IconButton, ListSkeleton, Note, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { pickAndUpload } from "@/lib/upload";

/** Business side of a chat (from B35): quick replies, a drafted reply, the WhatsApp 24-hour window, and the client's profile. */
export default function Conversation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { id: businessId, p } = useBiz();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const key = ["biz-chat", businessId, id];

  const q = useInfiniteQuery({
    queryKey: key,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => unwrap(api.GET("/v1/business/{businessId}/conversations/{id}", { params: { ...p({ id }), query: { before: pageParam, limit: 40 } } })),
    getNextPageParam: (pg) => pg.nextBefore ?? undefined,
    refetchInterval: 8000,
  });
  const convo = q.data?.pages[0]?.conversation;
  const messages = useMemo(() => q.data?.pages.flatMap((pg) => [...(pg.messages ?? [])].reverse()) ?? [], [q.data]);
  const loaded = !!q.data;
  useEffect(() => {
    if (loaded) { void qc.invalidateQueries({ queryKey: ["inbox-unread", businessId] }); void qc.invalidateQueries({ queryKey: ["conversations", businessId] }); }
  }, [loaded, qc, businessId]);

  const quick = useQuery({ queryKey: ["quick-replies", businessId], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/quick-replies", { params: p() })) });

  const send = useMutation({
    mutationFn: (body: { body?: string; attachments?: Attachment[] }) =>
      unwrap(api.POST("/v1/business/{businessId}/conversations/{id}/messages", { params: p({ id }), body: body as Schemas["MessagingControllerSendRequest"] })),
    onSuccess: (r) => {
      setText(""); setError(null);
      void qc.invalidateQueries({ queryKey: key });
      if (r.sentAsTemplate) Alert.alert("Sent as a notice", "They haven't messaged in the last day, so WhatsApp sent a short notice. Your message goes through when they reply.");
    },
    onError: (e) => setError(errorText(e, "Not sent. Try again.")),
  });
  const photo = useMutation({
    mutationFn: async () => {
      const f = await pickAndUpload("message_attachment");
      if (f) await send.mutateAsync({ attachments: [{ url: f.url, contentType: f.contentType }] });
    },
    onError: (e) => setError(errorText(e, "The photo was not sent.")),
  });
  const draft = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/assistant/reply-draft", { params: p(), body: { conversationId: id } })),
    onSuccess: (a) => { if (a.text) setText(a.text); },
    onError: (e) => setError(errorText(e)),
  });
  const archive = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/conversations/{id}/archive", { params: p({ id }), body: { archived: !convo?.archived } })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["conversations", businessId] }); router.back(); },
  });
  const openClient = useMutation({
    mutationFn: () => unwrap(api.GET("/v1/business/{businessId}/clients/lookup", { params: { ...p(), query: { phone: convo?.contact?.phone ?? "" } } })),
    onSuccess: (c) => c?.id ? router.push({ pathname: "/(business)/client/[id]", params: { id: c.id } }) : Alert.alert("Not a client yet", "They become a client when they book or order."),
    onError: () => Alert.alert("Not a client yet", "They become a client when they book or order."),
  });

  const name = convo?.contact?.name ?? convo?.contact?.phone ?? "Chat";
  const closed = convo?.channel === "whatsapp" && convo.windowOpen === false;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <View style={{ paddingHorizontal: 20 }}>
        <Header title={name} right={
          <View style={{ flexDirection: "row", gap: 8 }}>
            {convo?.contact?.phone && <IconButton icon={UserRound} label="Client profile" onPress={() => openClient.mutate()} />}
            <IconButton icon={Archive} label={convo?.archived ? "Move back to inbox" : "Archive"} onPress={() => archive.mutate()} />
          </View>
        } />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {q.isLoading ? <View style={{ padding: 20 }}><ListSkeleton rows={5} /></View> : q.isError ? <ErrorView retry={() => q.refetch()} /> : (
          <FlatList
            inverted
            data={messages}
            keyExtractor={(m) => m.id!}
            contentContainerStyle={{ padding: 16, gap: 8 }}
            onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
            renderItem={({ item, index }) => <Bubble m={item} showTime={index === messages.length - 1 || dayOf(messages[index + 1]) !== dayOf(item)} />}
            ListEmptyComponent={<View style={{ transform: [{ scaleY: -1 }], padding: 24 }}><T tone="ink2" center>No messages yet. Say hello.</T></View>}
          />
        )}
        {closed && <View style={{ paddingHorizontal: 16 }}><Note>It has been more than a day since they last wrote. WhatsApp only lets you send a short notice until they reply.</Note></View>}
        {error && <T v="small" tone="danger" style={{ paddingHorizontal: 16 }} accessibilityRole="alert">{error}</T>}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Chip label={draft.isPending ? "Writing…" : "Write a reply"} icon={Sparkles} onPress={() => !draft.isPending && draft.mutate()} />
          {(quick.data ?? []).map((r) => <Chip key={r.id} label={r.title ?? ""} onPress={() => setText(r.body ?? "")} />)}
        </ScrollView>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.white }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Send a photo" onPress={() => photo.mutate()} disabled={photo.isPending} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <ImagePlus size={22} color={photo.isPending ? colors.ink3 : colors.ink} strokeWidth={1.75} />
          </Pressable>
          <TextInput
            accessibilityLabel="Message"
            value={text}
            onChangeText={setText}
            placeholder="Message"
            placeholderTextColor={colors.ink3}
            multiline
            maxLength={2000}
            style={{ flex: 1, minHeight: 44, maxHeight: 140, borderRadius: 22, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontFamily: "DMSans_400Regular", fontSize: 15, color: colors.ink, backgroundColor: colors.bg }}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!text.trim() || send.isPending} onPress={() => send.mutate({ body: text.trim() })}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? colors.green : colors.line, alignItems: "center", justifyContent: "center" }}>
            <Send size={20} color={colors.white} strokeWidth={1.75} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
