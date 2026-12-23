import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft, Package } from "lucide-react-native";
import { duration, money } from "@plug/api-client";
import { Async, Badge, BottomBar, Button, Card, Empty, Header, IconButton, ListSkeleton, Photo, Screen, Section, T, colors } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { pay, returnUrl } from "@/lib/pay";
import { useStripeSafe } from "@/lib/useStripeSafe";
import { useBookingDraft } from "@/stores/booking";

type Choice = { kind: "single"; service: Schemas["ProfileServiceServiceItem"] } | { kind: "package"; pkg: Schemas["PromotionServicePackageView"] } | { kind: "plan"; plan: Schemas["PromotionServicePlanView"] };

const per = (interval?: string) => (interval === "year" ? "year" : interval === "week" ? "week" : "month");

/** C33 Packages and memberships. With a business: choose and buy. From Account: what you hold and what is left. */
export default function Packages() {
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  return slug ? <Buy slug={slug} /> : <Mine />;
}

function Buy({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const stripe = useStripeSafe();
  const draft = useBookingDraft();
  const q = useQuery({ queryKey: ["business", slug], queryFn: () => unwrap(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: slug } } })) });
  const p = q.data;
  const pkgs = p?.packages ?? [];
  const plans = p?.memberships ?? [];
  const single = p?.services?.flatMap((g) => g.services ?? []).find((s) => s.id === pkgs[0]?.serviceId);
  const choices: Choice[] = [...(single ? [{ kind: "single" as const, service: single }] : []), ...pkgs.map((pkg) => ({ kind: "package" as const, pkg })), ...plans.map((plan) => ({ kind: "plan" as const, plan }))];
  const [picked, setPicked] = useState<number>(single ? 1 : 0);
  const choice = choices[picked];
  const best = plans.length ? choices.findIndex((c) => c.kind === "plan") : -1;

  const buy = useMutation({
    mutationFn: async (c: Choice) => {
      const payment =
        c.kind === "package"
          ? await unwrap(api.POST("/v1/packages/{packageId}/purchase", { params: { path: { packageId: c.pkg.id! } }, body: { returnUrl: returnUrl() } }))
          : c.kind === "plan"
            ? await unwrap(api.POST("/v1/membership-plans/{planId}/subscribe", { params: { path: { planId: c.plan.id! } }, body: { returnUrl: returnUrl() } }))
            : null;
      if (!payment) return "paid" as const;
      return pay(payment, stripe);
    },
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["my-packages"] });
      if (r === "paid") {
        Alert.alert("All set", "It shows at checkout when you book, and in Account under Packages and memberships.", [{ text: "Book now", onPress: () => router.replace({ pathname: "/(customer)/business/[slug]", params: { slug } }) }, { text: "Done" }]);
      } else if (r === "failed") Alert.alert("Payment did not go through", "Nothing was taken. Try again.");
    },
    onError: (e) => Alert.alert("Could not start payment", e instanceof Error ? e.message : undefined),
  });

  const cta = !choice ? "Choose an option" : choice.kind === "single" ? `Book one session · ${money(choice.service.price, choice.service.currency)}` : choice.kind === "package" ? `Buy pack · ${money(choice.pkg.price, choice.pkg.currency)}` : `Join · ${money(choice.plan.price, choice.plan.currency)} / ${per(choice.plan.interval)}`;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Async q={q} skeleton={<SafeAreaView style={{ padding: 20 }}><ListSkeleton rows={3} /></SafeAreaView>}>
        {(b) => (
          <>
            <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
              <View>
                <Photo uri={b.coverUrl ?? b.photos?.[0]} height={200} />
                <SafeAreaView edges={["top"]} style={{ position: "absolute", left: 16 }}>
                  <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />
                </SafeAreaView>
              </View>
              <View style={{ padding: 20, gap: 12 }}>
                <View>
                  <T v="title">{b.name}</T>
                  <T v="small" tone="ink2">Packages and memberships</T>
                </View>
                {!choices.length && <Empty icon={Package} title="No packages yet" body="This business sells single sessions only." />}
                {choices.map((c, i) => {
                  const on = i === picked;
                  const { title, sub, price, extra } =
                    c.kind === "single"
                      ? { title: "Single session", sub: `${duration(c.service.durationMin)}, ${c.service.name}`, price: money(c.service.price, c.service.currency), extra: undefined }
                      : c.kind === "package"
                        ? { title: c.pkg.name, sub: c.pkg.description ?? `${c.pkg.sessions} sessions${c.pkg.validDays ? `. Use within ${Math.round(c.pkg.validDays / 30)} months` : ""}. Book any free slot.`, price: money(c.pkg.price, c.pkg.currency), extra: c.pkg.saving ? `Save ${money(c.pkg.saving, c.pkg.currency)}` : undefined }
                        : { title: c.plan.name, sub: c.plan.description ?? "Cancel anytime", price: `${money(c.plan.price, c.plan.currency)} / ${per(c.plan.interval)}`, extra: i === best ? "Best value" : undefined };
                  return (
                    <Pressable
                      key={i}
                      testID="package-option"
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => setPicked(i)}
                      style={{ backgroundColor: colors.white, borderRadius: 16, borderWidth: on ? 1.5 : 1, borderColor: on ? colors.accent : colors.line, padding: 16, gap: 6 }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center" }}>
                        <T v="heading" style={{ flex: 1 }}>{title}</T>
                        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 6 : 1.5, borderColor: on ? colors.accent : colors.line }} />
                      </View>
                      <T v="small" tone="ink2">{sub}</T>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <T v="title">{price}</T>
                        {extra && <Badge label={extra} />}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
            {choices.length > 0 && (
              <BottomBar>
                <Button
                  testID="buy"
                  title={cta}
                  loading={buy.isPending}
                  disabled={!choice}
                  onPress={() => {
                    if (choice?.kind === "single") {
                      draft.reset();
                      draft.set({ businessId: b.id, businessName: b.name, businessSlug: b.slug, serviceId: choice.service.id, serviceName: choice.service.name, durationMin: choice.service.durationMin, price: choice.service.price, currency: choice.service.currency, photo: choice.service.photo ?? b.coverUrl });
                      router.push({ pathname: "/(customer)/book/service", params: { slug } });
                    } else if (choice) buy.mutate(choice);
                  }}
                />
              </BottomBar>
            )}
          </>
        )}
      </Async>
    </View>
  );
}

function Mine() {
  const qc = useQueryClient();
  const pkgs = useQuery({ queryKey: ["my-packages"], queryFn: () => unwrap(api.GET("/v1/me/packages")) });
  const subs = useQuery({ queryKey: ["my-memberships"], queryFn: () => unwrap(api.GET("/v1/me/memberships")) });
  const cancel = useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/v1/me/memberships/{id}/cancel", { params: { path: { id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-memberships"] }),
  });
  const none = !pkgs.isLoading && !subs.isLoading && !pkgs.data?.length && !subs.data?.length;
  return (
    <Screen refreshing={pkgs.isRefetching} onRefresh={() => { void pkgs.refetch(); void subs.refetch(); }}>
      <Header title="Packages and memberships" />
      {none && <Empty icon={Package} title="Nothing here yet" body="Trainers and therapists often sell session packs that cost less per visit. Look for Packages on their page." />}
      <Async q={pkgs} skeleton={<ListSkeleton rows={2} />}>
        {(list) => list.length ? (
          <Section title="Packages">
            <View style={{ gap: 10 }}>
              {list.map((x) => (
                <Card key={x.id}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <T v="heading" style={{ flex: 1 }}>{x.pkg?.name}</T>
                    <Badge label={x.status === "active" ? `${x.sessionsLeft} left` : x.status === "expired" ? "Expired" : x.status ?? ""} kind={x.status === "active" ? "positive" : "neutral"} />
                  </View>
                  <T v="small" tone="ink2">{x.pkg?.serviceName}{x.expiresAt ? ` · use by ${new Date(x.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}</T>
                </Card>
              ))}
            </View>
          </Section>
        ) : null}
      </Async>
      <Async q={subs} skeleton={null}>
        {(list) => list.length ? (
          <Section title="Memberships">
            <View style={{ gap: 10 }}>
              {list.map((m) => (
                <Card key={m.id}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <T v="heading" style={{ flex: 1 }}>{m.plan?.name}</T>
                    <Badge label={m.status === "active" ? "Active" : m.status === "cancelling" ? "Ends soon" : m.status ?? ""} kind={m.status === "active" ? "positive" : "neutral"} />
                  </View>
                  <T v="small" tone="ink2">
                    {money(m.plan?.price, m.plan?.currency)} / {per(m.plan?.interval)}
                    {m.currentPeriodEnd ? ` · ${m.status === "active" ? "renews" : "ends"} ${new Date(m.currentPeriodEnd).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}
                  </T>
                  {m.status === "active" && (
                    <Button title="Cancel membership" kind="secondary" small loading={cancel.isPending}
                      onPress={() => Alert.alert("Cancel membership?", "It stays active until the end of this period.", [{ text: "Keep it", style: "cancel" }, { text: "Cancel membership", style: "destructive", onPress: () => cancel.mutate(m.id!) }])} />
                  )}
                </Card>
              ))}
            </View>
          </Section>
        ) : null}
      </Async>
    </Screen>
  );
}
