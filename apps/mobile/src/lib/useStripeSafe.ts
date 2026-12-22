import { useStripe } from "@stripe/stripe-react-native";
import { config } from "./config";
import type { StripeLike } from "./pay";

/** Stripe's hooks need StripeProvider, which is only mounted when a publishable key is set. */
export function useStripeSafe(): StripeLike | undefined {
  if (!config.stripeKey) return undefined;
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useStripe() as unknown as StripeLike;
}
