import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { Check } from "lucide-react-native";
import { duration, money } from "@plug/api-client";
import { Async, Button, Header, List, Photo, Row, Screen, Section, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBookingDraft } from "@/stores/booking";

/** C11 Service details: description, photo, add-ons. */
export default function ServiceDetails() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const d = useBookingDraft();
  const q = useQuery({ queryKey: ["business", slug], queryFn: () => unwrap(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: slug } } })) });
  const service = q.data?.services?.flatMap((g) => g.services ?? []).find((s) => s.id === d.serviceId);
  const chosen = service?.addons?.filter((a) => d.addonIds.includes(a.id!)) ?? [];
  const total = (service?.price ?? 0) + chosen.reduce((n, a) => n + (a.price ?? 0), 0);
  const minutes = (service?.durationMin ?? 0) + chosen.reduce((n, a) => n + (a.durationMin ?? 0), 0);

  return (
    <Screen bottom={<Button testID="pick-time" title={`Choose a time · ${money(total, service?.currency)}`} onPress={() => router.push("/(customer)/book/time")} disabled={!service} />}>
      <Header title={d.businessName} />
      <Async q={q}>
        {() =>
          service ? (
            <>
              {service.photo && <Photo uri={service.photo} height={200} radius={16} />}
              <View style={{ gap: 6 }}>
                <T v="title">{service.name}</T>
                <T tone="ink2">
                  {duration(minutes)} · {service.priceFrom ? "from " : ""}
                  {money(service.price, service.currency)}
                  {service.deposit ? ` · ${money(service.deposit, service.currency)} deposit` : ""}
                </T>
              </View>
              {service.description && <T>{service.description}</T>}
              {service.addons && service.addons.length > 0 && (
                <Section title="Add-ons">
                  <List>
                    {service.addons.map((a) => {
                      const on = d.addonIds.includes(a.id!);
                      return (
                        <Row
                          key={a.id}
                          testID="addon"
                          title={a.name}
                          sub={a.durationMin ? `Adds ${duration(a.durationMin)}` : undefined}
                          right={
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                              <T v="bodyStrong">+{money(a.price, service.currency)}</T>
                              <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : colors.white, alignItems: "center", justifyContent: "center" }}>
                                {on && <Check size={16} color={colors.white} strokeWidth={2} />}
                              </View>
                            </View>
                          }
                          onPress={() => d.set({ addonIds: on ? d.addonIds.filter((x) => x !== a.id) : [...d.addonIds, a.id!], start: undefined })}
                        />
                      );
                    })}
                  </List>
                </Section>
              )}
            </>
          ) : (
            <T tone="ink2">This service is no longer available.</T>
          )
        }
      </Async>
    </Screen>
  );
}
