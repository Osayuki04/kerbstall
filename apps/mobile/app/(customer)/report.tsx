import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Button, Chip, Field, Header, Note, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";

const REASONS = ["Not who they say they are", "Unsafe or harmful", "Scam or fraud", "Offensive content", "Something else"];

/** Report a business or a review. It goes to the Kerbstall team's review queue in /admin. */
export default function Report() {
  const { targetType, targetId } = useLocalSearchParams<{ targetType: string; targetId: string }>();
  const [reason, setReason] = useState<string>();
  const [details, setDetails] = useState("");
  const send = useMutation({ mutationFn: () => unwrap(api.POST("/v1/reports", { body: { targetType, targetId, reason: reason!, details: details.trim() || undefined } })) });

  if (send.isSuccess) {
    return (
      <Screen>
        <Header title="Report" />
        <Note>Thanks. The Kerbstall team will look at this, usually within a day. We never tell the business who reported them.</Note>
        <Button title="Done" onPress={() => router.back()} />
      </Screen>
    );
  }
  return (
    <Screen bottom={<Button title="Send report" disabled={!reason} loading={send.isPending} onPress={() => send.mutate()} />}>
      <Header title="Report" />
      <T v="heading">What is wrong?</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {REASONS.map((r) => <Chip key={r} label={r} on={reason === r} onPress={() => setReason(r)} />)}
      </View>
      <Field label="Details (optional)" value={details} onChangeText={setDetails} multiline maxLength={1000} style={{ minHeight: 100, textAlignVertical: "top", paddingTop: 14 }} />
      {send.isError && <T v="small" tone="danger">The report was not sent. Try again.</T>}
    </Screen>
  );
}
