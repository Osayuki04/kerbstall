import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Button, Field, Header, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/stores/session";

const schema = z.object({
  name: z.string().trim().min(2, "Add your name").max(80),
  email: z.union([z.literal(""), z.string().trim().email("That email does not look right")]),
});

/** C05 Name and email. Email is optional: receipts go there if you add one. */
export default function Profile() {
  const { setMe, mode } = useSession();
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { name: "", email: "" } });

  const save = handleSubmit(async (v) => {
    const me = await unwrap(api.PATCH("/v1/me", { body: { name: v.name, email: v.email || undefined, defaultMode: mode } }));
    setMe(me);
    router.replace(mode === "business" ? "/(business-onboarding)" : "/(auth)/location");
  });

  return (
    <Screen bottom={<Button testID="save-profile" title="Continue" onPress={save} loading={formState.isSubmitting} />}>
      <Header back={false} />
      <T v="display">What should we call you?</T>
      <T tone="ink2">Businesses see your name on bookings and orders.</T>
      <Controller control={control} name="name" render={({ field, fieldState }) => (
        <Field testID="name" label="Full name" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} autoComplete="name" textContentType="name" error={fieldState.error?.message} autoFocus />
      )} />
      <Controller control={control} name="email" render={({ field, fieldState }) => (
        <Field label="Email (optional)" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} keyboardType="email-address" autoCapitalize="none" autoComplete="email" hint="For receipts. We do not send marketing unless you ask." error={fieldState.error?.message} />
      )} />
    </Screen>
  );
}
