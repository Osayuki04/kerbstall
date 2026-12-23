import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Alert } from "react-native";
import type { Schemas } from "@plug/api-client";
import { config } from "./config";

type Payment = Schemas["PaymentServicePaymentView"];
export type PayResult = "paid" | "cancelled" | "failed";

/** Where hosted checkouts send people back to. The auth session closes the browser when it sees this. */
export const returnUrl = () => Linking.createURL("pay/return");

/**
 * Pays a payment the API created. Paystack and Flutterwave: hosted checkout in an in-app browser.
 * Stripe: PaymentSheet (card, Apple Pay, Google Pay, Pay by Bank). Locally, the fake Stripe provider is paid
 * by asking the API to send its signed webhook. Either way the booking or order only changes on the webhook,
 * so callers poll the booking or order afterwards.
 */
export async function pay(payment: Payment, stripe?: StripeLike): Promise<PayResult> {
  if (payment.checkoutUrl) {
    const r = await WebBrowser.openAuthSessionAsync(payment.checkoutUrl, returnUrl());
    return r.type === "success" ? "paid" : "cancelled";
  }
  const secret = payment.clientSecret;
  if (!secret) return "failed";
  if (secret.startsWith("fake_secret_")) return testCheckout(secret.slice("fake_secret_".length));
  if (!stripe || !config.stripeKey) return "failed";
  const init = await stripe.initPaymentSheet({
    paymentIntentClientSecret: secret,
    merchantDisplayName: "Kerbstall",
    returnURL: returnUrl(),
    applePay: { merchantCountryCode: "GB" },
    googlePay: { merchantCountryCode: "GB", testEnv: __DEV__ },
    appearance: { colors: { primary: "#0B0B0B" }, shapes: { borderRadius: 10 } },
  });
  if (init.error) return "failed";
  const res = await stripe.presentPaymentSheet();
  if (!res.error) return "paid";
  return res.error.code === "Canceled" ? "cancelled" : "failed";
}

export interface StripeLike {
  initPaymentSheet: (p: Record<string, unknown>) => Promise<{ error?: { code: string; message: string } }>;
  presentPaymentSheet: () => Promise<{ error?: { code: string; message: string } }>;
}

function testCheckout(ref: string): Promise<PayResult> {
  return new Promise((resolve) => {
    const send = (outcome: "succeed" | "fail") =>
      fetch(`${config.apiUrl}/v1/dev/payments/stripe/${encodeURIComponent(ref)}/${outcome}`, { method: "POST" })
        .then(() => resolve(outcome === "succeed" ? "paid" : "failed"))
        .catch(() => resolve("failed"));
    Alert.alert("Test checkout", "Local sandbox: no money moves.", [
      { text: "Decline", style: "destructive", onPress: () => void send("fail") },
      { text: "Cancel", style: "cancel", onPress: () => resolve("cancelled") },
      { text: "Pay with test card", onPress: () => void send("succeed") },
    ]);
  });
}
