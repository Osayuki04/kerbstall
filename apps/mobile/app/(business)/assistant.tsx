import { useMutation, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Send } from "lucide-react-native";
import { errorText, showError } from "@/components/biz";
import { Button, Card, Chip, Header, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

type Turn = { id: string; mine: boolean; text: string };
type Suggestion = { label: string; run: () => Promise<{ text?: string }> };

/** B44 Assistant: the weekly round-up with one-tap actions, and questions about the business. */
export default function Assistant() {
  const { id, p, food } = useBiz();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const list = useRef<FlatList<Turn>>(null);

  const summary = useQuery({
    queryKey: ["assistant-summary", id],
    queryFn: async () => { const r = await api.GET("/v1/business/{businessId}/assistant/summary", { params: p() }); return r.data ?? null; },
  });
  const usage = useQuery({ queryKey: ["assistant-usage", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/assistant/usage", { params: p() })) });
  const services = useQuery({ queryKey: ["services", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/services", { params: p() })), enabled: !food });
  const products = useQuery({ queryKey: ["products", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/products", { params: p() })), enabled: food });

  const ask = useMutation({
    mutationFn: async (s: { label: string; run: () => Promise<{ text?: string }> }) => s.run(),
    onMutate: (s) => setTurns((t) => [...t, { id: `${Date.now()}-q`, mine: true, text: s.label }]),
    onSuccess: (a) => { setTurns((t) => [...t, { id: `${Date.now()}-a`, mine: false, text: a.text ?? "" }]); void usage.refetch(); },
    onError: (e) => setTurns((t) => [...t, { id: `${Date.now()}-e`, mine: false, text: errorText(e, "That didn't work. Try again in a moment.") }]),
    onSettled: () => setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50),
  });

  const first = food ? products.data?.[0] : services.data?.[0];
  const suggestions: Suggestion[] = [
    ...(first ? [{ label: `Write a description for ${first.name?.toLowerCase()}`, run: () => unwrap(api.POST("/v1/business/{businessId}/assistant/describe", { params: p(), body: { kind: food ? "product" : "service", id: first.id } })) }] : []),
    { label: `Auto-reply to "Are you free Saturday?"`, run: () => unwrap(api.POST("/v1/business/{businessId}/assistant/reply-draft", { params: p(), body: { message: "Are you free Saturday?" } })) },
    { label: "Plan next week", run: () => unwrap(api.POST("/v1/business/{businessId}/assistant/plan-week", { params: p() })) },
    { label: food ? "Which dishes sell out first?" : "Who hasn't been back in a while?", run: () => unwrap(api.POST("/v1/business/{businessId}/assistant/ask", { params: p(), body: { question: food ? "Which dishes sell out first?" : "Who hasn't been back in a while?" } })) },
  ];
  const send = () => {
    const q = text.trim();
    if (!q) return;
    setText("");
    ask.mutate({ label: q, run: () => unwrap(api.POST("/v1/business/{businessId}/assistant/ask", { params: p(), body: { question: q } })) });
  };

  const message = useMutation({
    mutationFn: (customerId: string) => unwrap(api.POST("/v1/business/{businessId}/conversations", { params: p(), body: { customerId } })),
    onSuccess: (c) => router.push({ pathname: "/(business)/conversation/[id]", params: { id: c.id! } }),
    onError: showError,
  });
  const action = (type?: string, data?: Record<string, unknown>) => {
    if (type === "create_offer") router.push({ pathname: "/(business)/codes", params: { code: String(data?.suggestedCode ?? ""), percent: String(data?.percentOff ?? 10) } });
    if (type === "message_regulars") {
      const people = (data?.clients ?? []) as { customerId: string; name: string }[];
      Alert.alert("Message who?", undefined, [...people.slice(0, 6).map((c) => ({ text: c.name, onPress: () => message.mutate(c.customerId) })), { text: "Cancel", style: "cancel" as const }]);
    }
  };

  const left = usage.data && !usage.data.pro ? usage.data.remaining : undefined;
  const s = summary.data;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <View style={{ paddingHorizontal: 20 }}><Header title="Assistant" /></View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <FlatList
          ref={list}
          data={turns}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ padding: 20, gap: 12 }}
          ListHeaderComponent={s ? (
            <Card>
              <T v="caption" tone="accent" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>Your week</T>
              <T v="heading">{s.headline}</T>
              <T v="small" tone="ink2">{s.body}</T>
              {(s.actions?.length ?? 0) > 0 && (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  {s.actions!.map((a, i) => <Button key={a.type} small kind={i === 0 ? "quiet" : "secondary"} style={{ flex: 1 }} title={a.label ?? ""} onPress={() => action(a.type, a.data as Record<string, unknown>)} />)}
                </View>
              )}
            </Card>
          ) : summary.isLoading ? undefined : (
            <Card><T v="small" tone="ink2">Your first weekly round-up arrives on Monday morning. Meanwhile, ask anything about your bookings, clients or takings.</T></Card>
          )}
          renderItem={({ item }) => (
            <View style={{ alignSelf: item.mine ? "flex-end" : "flex-start", maxWidth: "85%", backgroundColor: item.mine ? colors.accent : colors.white, borderWidth: item.mine ? 0 : 1, borderColor: colors.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }}>
              <T tone={item.mine ? "white" : "ink"}>{item.text}</T>
            </View>
          )}
          ListFooterComponent={ask.isPending ? <T v="small" tone="ink3">Thinking…</T> : undefined}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
          {suggestions.map((sg) => <Chip key={sg.label} label={sg.label} onPress={() => !ask.isPending && ask.mutate(sg)} />)}
        </ScrollView>
        {left !== undefined && <T v="caption" tone="ink3" center>{left > 0 ? `${left} questions left today on the free plan` : "That's today's free questions. Kerbstall Pro has more."}</T>}
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.white }}>
          <TextInput
            accessibilityLabel="Ask anything about your business"
            value={text}
            onChangeText={setText}
            placeholder="Ask anything about your business"
            placeholderTextColor={colors.ink3}
            multiline
            maxLength={1000}
            onSubmitEditing={send}
            style={{ flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontFamily: "Geist_400Regular", fontSize: 15, color: colors.ink, backgroundColor: colors.bg }}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Ask" disabled={!text.trim() || ask.isPending || left === 0} onPress={send}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() && left !== 0 ? colors.accent : colors.line, alignItems: "center", justifyContent: "center" }}>
            <Send size={20} color={colors.white} strokeWidth={1.75} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
