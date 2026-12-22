import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { errorText } from "@/components/biz";
import { Button, Field, Header, LinkText, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

/** Confirm the business email with the 6-digit code we sent (part of B09's checks). */
export default function ConfirmEmail() {
  const qc = useQueryClient();
  const { business, p } = useBiz();
  const [code, setCode] = useState("");
  const confirm = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/verification/email/confirm", { params: p(), body: { code } })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["verification"] }); router.back(); },
  });
  const resend = useMutation({ mutationFn: () => api.POST("/v1/business/{businessId}/verification/email/start", { params: p() }) });
  return (
    <Screen bottom={<Button testID="email-confirm" title="Confirm" disabled={code.length !== 6} loading={confirm.isPending} onPress={() => confirm.mutate()} />}>
      <Header title="Confirm your email" />
      <T tone="ink2">Enter the 6-digit code we sent to {business?.email ?? "your email"}.</T>
      <Field testID="email-code" label="Code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus error={confirm.isError ? errorText(confirm.error) : null} />
      <LinkText label={resend.isSuccess ? "Sent again" : "Send a new code"} onPress={() => resend.mutate()} />
    </Screen>
  );
}
