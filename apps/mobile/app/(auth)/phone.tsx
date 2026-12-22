import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { toE164 } from "@plug/api-client";
import { Button, Chips, Chip, Field, Header, Screen, T } from "@/components/ui";
import { sendCode } from "@/lib/session";

const COUNTRIES = [
  { key: "GB", label: "UK +44" },
  { key: "NG", label: "Nigeria +234" },
  { key: "GH", label: "Ghana +233" },
];

/** C03 Phone number. Also used by C04 Log in. */
export default function Phone() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [country, setCountry] = useState("GB");
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const phone = toE164(raw, country);
    if (!phone) return setError("Enter a mobile number, like 07700 900123");
    setBusy(true);
    setError(null);
    try {
      await sendCode(phone);
      router.push({ pathname: "/(auth)/code", params: { phone, next: next ?? "create" } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen bottom={<Button testID="send-code" title="Text me a code" onPress={submit} loading={busy} disabled={!raw} />}>
      <Header />
      <T v="display">{next === "login" ? "Welcome back" : "Your mobile number"}</T>
      <T tone="ink2">We will text you a 6-digit code. We never share your number without a booking or order.</T>
      <Chips>{COUNTRIES.map((c) => <Chip key={c.key} label={c.label} on={country === c.key} onPress={() => setCountry(c.key)} />)}</Chips>
      <View>
        <Field testID="phone" label="Mobile number" value={raw} onChangeText={setRaw} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder={country === "GB" ? "07700 900123" : "0803 123 4567"} error={error} onSubmitEditing={submit} autoFocus />
      </View>
    </Screen>
  );
}
