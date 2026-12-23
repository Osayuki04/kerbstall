import { router } from "expo-router";
import { Lock } from "lucide-react-native";
import { StepTop } from "@/components/biz";
import { PayoutSetup } from "@/components/PayoutSetup";
import { Button, Note, Screen } from "@/components/ui";
import { useAccounts } from "@/lib/biz";

/** B08 Get paid: where payouts go. Then on to review. */
export default function Payouts() {
  const accounts = useAccounts();
  const has = (accounts.data?.accounts ?? []).length > 0;
  return (
    <Screen bottom={<Button testID="payouts-continue" title="Continue" disabled={!has} onPress={() => router.push("/(business-onboarding)/review")} />}>
      <StepTop step={7} title="Get paid" body="Deposits and payments go straight to your bank. We never hold your money longer than the provider needs." />
      <PayoutSetup />
      <Note icon={Lock}>Your bank details go to the payment provider, not to Kerbstall.</Note>
    </Screen>
  );
}
