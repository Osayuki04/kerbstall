import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Copy, Globe } from "lucide-react-native";
import { errorText } from "@/components/biz";
import { SiteDesign, useSite } from "@/components/SiteDesign";
import { Async, Badge, Button, Card, Field, Header, List, Note, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";

const STATUS: Record<string, { label: string; kind: "positive" | "warn" | "danger" | "neutral" }> = {
  active: { label: "Connected", kind: "positive" },
  pending: { label: "Waiting for DNS", kind: "warn" },
  verifying: { label: "Checking", kind: "warn" },
  failed: { label: "Not working", kind: "danger" },
};

/** B43 Website: your own domain (Kerbstall Pro, through Cloudflare for SaaS), theme and brand colour. */
export default function Domain() {
  const qc = useQueryClient();
  const { id, p } = useBiz();
  const site = useSite();
  const [domain, setDomain] = useState("");
  const set = (s: unknown) => qc.setQueryData(["site", id], s);
  const connect = useMutation({ mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/site/domain", { params: p(), body: { domain: domain.trim().toLowerCase() } })), onSuccess: (s) => { set(s); setDomain(""); } });
  const check = useMutation({ mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/site/domain/check", { params: p() })), onSuccess: set });
  const remove = useMutation({ mutationFn: () => unwrap(api.DELETE("/v1/business/{businessId}/site/domain", { params: p() })), onSuccess: set });

  return (
    <Screen refreshing={site.isRefetching} onRefresh={() => void site.refetch()}>
      <Header title="Website" />
      <Async q={site}>
        {(s) => {
          const d = s.domain;
          const st = STATUS[d?.status ?? ""] ?? { label: d?.status ?? "", kind: "neutral" as const };
          return (
            <>
              {d?.domain ? (
                <Card>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <T v="caption" tone="ink2" style={{ flex: 1 }}>Your domain</T>
                    <Badge label={st.label} kind={st.kind} />
                  </View>
                  <T v="heading">{d.domain}</T>
                  <T v="small" tone="ink2">Also works at {s.url?.replace(/^https?:\/\//, "")}</T>
                  {d.status !== "active" && (
                    <View style={{ gap: 10, marginTop: 6 }}>
                      <T v="small" tone="ink2">Add these records where you bought the domain. It can take up to a day to work.</T>
                      <List>
                        {(d.records ?? []).map((r, i) => (
                          <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Copy ${r.type} record value`} onPress={() => void Clipboard.setStringAsync(r.value ?? "")} style={{ paddingVertical: 10, gap: 2 }}>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                              <Badge label={r.type ?? ""} kind="neutral" />
                              <T v="small" style={{ flex: 1 }} lines={1}>{r.name}</T>
                              <Copy size={16} color={colors.ink3} strokeWidth={1.75} />
                            </View>
                            <T v="caption" tone="ink2" lines={2}>{r.value}</T>
                          </Pressable>
                        ))}
                      </List>
                      {d.error && <T v="small" tone="danger">{d.error}</T>}
                      <Button small kind="secondary" title="Check now" loading={check.isPending} onPress={() => check.mutate()} />
                    </View>
                  )}
                  <Button small kind="danger" title="Disconnect" onPress={() => Alert.alert("Disconnect this domain?", "Your kerbstall.com link keeps working.", [{ text: "Cancel", style: "cancel" }, { text: "Disconnect", style: "destructive", onPress: () => remove.mutate() }])} />
                </Card>
              ) : s.pro ? (
                <View style={{ gap: 10 }}>
                  <Field testID="domain" label="Connect your domain" value={domain} onChangeText={setDomain} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="ivyhairstudio.co.uk" />
                  <Button title="Connect" icon={Globe} disabled={!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(domain.trim())} loading={connect.isPending} onPress={() => connect.mutate()} />
                  {connect.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(connect.error)}</T>}
                </View>
              ) : (
                <Card onPress={() => router.push("/(business)/plan")}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Globe size={18} color={colors.ink3} strokeWidth={1.75} />
                    <T tone="ink3" style={{ flex: 1 }}>Connect your own domain</T>
                    <Badge label="Pro" kind="solid" />
                  </View>
                </Card>
              )}
              <SiteDesign site={s} />
              <Note>Your page works on {s.url?.replace(/^https?:\/\//, "")} whatever you choose here.</Note>
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
