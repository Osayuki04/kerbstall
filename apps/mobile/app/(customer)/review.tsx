import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Star } from "lucide-react-native";
import { Button, Field, Header, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";

const WORDS = ["", "Poor", "Not great", "Good", "Very good", "Brilliant"];

/** C18 Leave a review: stars and a few words, after a completed visit or a collected order. */
export default function Review() {
  const { appointmentId, orderId, name } = useLocalSearchParams<{ appointmentId?: string; orderId?: string; name?: string }>();
  const qc = useQueryClient();
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/reviews", { body: { appointmentId, orderId, rating, body: body.trim() || undefined } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [appointmentId ? "booking" : "order", appointmentId ?? orderId] });
      router.back();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Your review was not sent."),
  });

  return (
    <Screen bottom={<Button testID="send-review" title="Post review" disabled={!rating} loading={send.isPending} onPress={() => send.mutate()} />}>
      <Header title="Leave a review" />
      <T v="title">How was {name || "it"}?</T>
      <View style={{ flexDirection: "row", gap: 12, justifyContent: "center", paddingVertical: 12 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: n <= rating }} accessibilityLabel={`${n} star${n > 1 ? "s" : ""}`} onPress={() => setRating(n)} hitSlop={6}>
            <Star size={40} color={n <= rating ? colors.accent : colors.line} fill={n <= rating ? colors.accent : "transparent"} strokeWidth={1.5} />
          </Pressable>
        ))}
      </View>
      <T tone="ink2" center>{rating ? WORDS[rating] : "Tap a star"}</T>
      <Field label="Tell others about it (optional)" value={body} onChangeText={setBody} multiline maxLength={1000} placeholder="What went well? Anything to know?" style={{ minHeight: 120, textAlignVertical: "top", paddingTop: 14 }} />
      <T v="caption" tone="ink3">Your first name and initial show with your review. The business can reply to it.</T>
      {error && <T v="small" tone="danger" accessibilityRole="alert">{error}</T>}
    </Screen>
  );
}
