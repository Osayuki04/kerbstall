import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { ActionSheetIOS, Alert, Platform, View } from "react-native";
import { FileCheck2, FileText, Home, ShieldCheck } from "lucide-react-native";
import { StepTop, showError } from "@/components/biz";
import { Badge, Button, Field, List, Row, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { checkStatus, useBiz, useVerification } from "@/lib/biz";
import { pickAndUpload } from "@/lib/upload";

type DocType = "address" | "licence";
const LICENSED = ["massage", "tattoo", "piercing", "aesthetics"];

/** Asks camera or library, the same way on both platforms. */
function chooseSource(): Promise<"camera" | "library" | null> {
  return new Promise((resolve) => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions({ options: ["Take photo", "Upload a file", "Cancel"], cancelButtonIndex: 2 }, (i) => resolve(i === 0 ? "camera" : i === 1 ? "library" : null));
    } else {
      Alert.alert("Add a document", undefined, [
        { text: "Take photo", onPress: () => resolve("camera") },
        { text: "Upload a file", onPress: () => resolve("library") },
        { text: "Cancel", style: "cancel", onPress: () => resolve(null) },
      ], { cancelable: true, onDismiss: () => resolve(null) });
    }
  });
}

/** B07 Licences and documents: proof of address for everyone, a licence or insurance where the work needs one. */
export default function Licences() {
  const qc = useQueryClient();
  const { business, p } = useBiz();
  const v = useVerification();
  const [company, setCompany] = useState("");
  const food = business?.type === "food" || business?.type === "mixed";
  const licensed = (business?.categories ?? []).some((c) => LICENSED.includes(c));

  const add = useMutation({
    mutationFn: async ({ type, kind }: { type: DocType; kind: string }) => {
      const src = await chooseSource();
      if (!src) return null;
      const up = await pickAndUpload(type === "address" ? "id_document" : "licence", { camera: src === "camera" });
      if (!up) return null;
      const details: Record<string, string> = { kind };
      if (company.trim()) details.companyNumber = company.trim();
      return unwrap(api.POST("/v1/business/{businessId}/verification/documents", { params: p(), body: { type, documents: [up.path], details: details as never } }));
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["verification"] }),
    onError: showError,
  });

  const files = (v.data?.checks ?? []).filter((c) => c.type === "address" || c.type === "licence");
  const addressStatus = checkStatus(v.data, "address");
  const licenceStatus = files.some((f) => f.type === "licence") ? (licensed ? checkStatus(v.data, "licence") : "pending") : "missing";
  const rowRight = (status: string, type: DocType, kind: string) =>
    status === "missing" || status === "rejected" || status === "needs_info"
      ? <Button small kind="quiet" title={status === "missing" ? "Add" : "Replace"} loading={add.isPending && add.variables?.kind === kind} onPress={() => add.mutate({ type, kind })} />
      : <Badge label={status === "approved" ? "Checked" : "Uploaded"} />;

  const ready = addressStatus !== "missing" && (!licensed || licenceStatus !== "missing");
  const next = () => (food ? router.push({ pathname: "/(business)/food-safety", params: { onboarding: "1" } }) : router.push("/(business-onboarding)/payouts"));

  return (
    <Screen bottom={<Button testID="licences-continue" title="Continue" disabled={!ready} onPress={next} />}>
      <StepTop step={5} title="Licences and documents" body={licensed ? "Your kind of work needs a licence from your council. Add it with proof of address." : "Add proof of address. Insurance or a qualification helps clients trust you."} />
      <List>
        <Row left={<Home size={20} color={colors.ink} strokeWidth={1.75} />} title="Proof of address" sub="Bank statement or bill from the last 3 months" right={rowRight(addressStatus, "address", "proof_of_address")} />
        <Row left={<ShieldCheck size={20} color={colors.ink} strokeWidth={1.75} />} title={licensed ? "Council licence" : "Insurance"} sub={licensed ? "Special treatment or premises licence" : "Optional. Public liability cover"} right={rowRight(licenceStatus === "missing" ? "missing" : licenceStatus, "licence", licensed ? "council_licence" : "insurance")} />
        {!licensed && <Row left={<FileCheck2 size={20} color={colors.ink} strokeWidth={1.75} />} title="Qualification" sub="Optional. Certificate or diploma" right={<Button small kind="quiet" title="Add" onPress={() => add.mutate({ type: "licence", kind: "qualification" })} />} />}
      </List>
      <Field label="Company number (optional)" value={company} onChangeText={setCompany} autoCapitalize="characters" hint="Only for limited companies. Sent with your next document." maxLength={12} />
      {files.length > 0 && (
        <View style={{ gap: 8 }}>
          <T v="small" tone="ink2">Your files</T>
          <List>
            {files.map((f) => (
              <Row key={f.id} left={<FileText size={20} color={colors.ink2} strokeWidth={1.75} />}
                title={String((f.details as Record<string, unknown> | undefined)?.kind ?? f.type).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())}
                sub={`${f.documents?.length ?? 0} file${f.documents?.length === 1 ? "" : "s"} · ${f.status === "approved" ? "checked" : f.status === "rejected" ? "not accepted" : "waiting for a check"}`}
              />
            ))}
          </List>
        </View>
      )}
    </Screen>
  );
}
