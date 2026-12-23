import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, View } from "react-native";
import { CreditCard, Plus, Trash2 } from "lucide-react-native";
import { Async, Badge, Button, Empty, Header, List, ListSkeleton, Note, Row, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { config } from "@/lib/config";
import { returnUrl } from "@/lib/pay";
import { useStripeSafe } from "@/lib/useStripeSafe";

/** C22 Payment methods: saved cards for one-tap deposits. Card details stay with Stripe; we only keep brand and last four. */
export default function PaymentMethods() {
  const qc = useQueryClient();
  const stripe = useStripeSafe();
  const q = useQuery({ queryKey: ["cards"], queryFn: () => unwrap(api.GET("/v1/me/payment-methods")) });

  const add = useMutation({
    mutationFn: async () => {
      const s = await unwrap(api.POST("/v1/me/payment-methods/setup"));
      if (s.setupIntentClientSecret?.startsWith("fake_")) return; // the local fake vault saves a test card straight away
      if (!stripe || !config.stripeKey) throw new Error("Cards can't be added in this build.");
      const init = await stripe.initPaymentSheet({
        merchantDisplayName: "Kerbstall",
        customerId: s.customerId,
        customerEphemeralKeySecret: s.ephemeralKey,
        setupIntentClientSecret: s.setupIntentClientSecret,
        returnURL: returnUrl(),
        appearance: { colors: { primary: colors.accent }, shapes: { borderRadius: 12 } },
      });
      if (init.error) throw new Error(init.error.message);
      const r = await stripe.presentPaymentSheet();
      if (r.error && r.error.code !== "Canceled") throw new Error(r.error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cards"] }),
    onError: (e) => Alert.alert("Card not added", e instanceof Error ? e.message : undefined),
  });
  const remove = useMutation({
    mutationFn: (cardId: string) => api.DELETE("/v1/me/payment-methods/{cardId}", { params: { path: { cardId } } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cards"] }),
  });

  return (
    <Screen bottom={<Button title="Add a card" icon={Plus} onPress={() => add.mutate()} loading={add.isPending} />}>
      <Header title="Payment methods" />
      <Async q={q} skeleton={<ListSkeleton rows={2} />} empty={(cards) => (cards.length ? null : <Empty icon={CreditCard} title="No saved cards" body="Save a card to pay deposits in one tap. Apple Pay, Google Pay and bank payments are always offered at checkout." />)}>
        {(cards) => (
          <List>
            {cards.map((c) => (
              <Row
                key={c.id}
                left={<CreditCard size={22} color={colors.ink} strokeWidth={1.75} />}
                title={<View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><T v="bodyStrong">{cap(c.brand)} ending {c.last4}</T>{c.isDefault && <Badge label="Default" kind="neutral" />}</View>}
                sub={`Expires ${String(c.expMonth).padStart(2, "0")}/${String(c.expYear).slice(-2)}`}
                right={<Trash2 size={20} color={colors.ink2} strokeWidth={1.75} />}
                onPress={() => Alert.alert("Remove this card?", `${cap(c.brand)} ending ${c.last4}`, [{ text: "Keep", style: "cancel" }, { text: "Remove", style: "destructive", onPress: () => remove.mutate(c.id!) }])}
              />
            ))}
          </List>
        )}
      </Async>
      <Note>Payments are handled by Stripe. Kerbstall never sees or stores your full card number.</Note>
    </Screen>
  );
}

const cap = (s?: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : "Card");
