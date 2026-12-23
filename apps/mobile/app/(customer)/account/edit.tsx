import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Pressable, View } from "react-native";
import { Camera, MapPin } from "lucide-react-native";
import { z } from "zod";
import { Avatar, Button, Field, Header, List, Row, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { pickAndUpload } from "@/lib/upload";
import { useSession } from "@/stores/session";

const schema = z.object({
  name: z.string().trim().min(2, "Add your name").max(80),
  email: z.union([z.literal(""), z.string().trim().email("That email does not look right")]),
});
type Form = z.infer<typeof schema>;

/** C21 Edit profile: photo, name, email, home area. The phone number is the login, so it is shown but not edited here. */
export default function EditProfile() {
  const me = useSession((s) => s.me);
  const setMe = useSession((s) => s.setMe);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { name: me?.name ?? "", email: me?.email ?? "" } });

  const save = useMutation({
    mutationFn: (f: Form) => unwrap(api.PATCH("/v1/me", { body: { name: f.name.trim(), email: f.email.trim() || undefined } })),
    onSuccess: (m) => { setMe(m); router.back(); },
    onError: (e) => setError(e instanceof Error ? e.message : "Not saved. Try again."),
  });
  const photo = useMutation({
    mutationFn: async () => {
      const f = await pickAndUpload("avatar", { square: true });
      if (f) setMe(await unwrap(api.PATCH("/v1/me", { body: { avatarUrl: f.url } })));
    },
    onError: (e) => setError(e instanceof Error ? e.message : "The photo did not upload."),
  });
  const locate = useMutation({
    mutationFn: async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") throw new Error("Allow location in Settings to update your area.");
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const round = (n: number) => Math.round(n * 100) / 100;
      setMe(await unwrap(api.PATCH("/v1/me", { body: { homeLat: round(pos.coords.latitude), homeLng: round(pos.coords.longitude) } })));
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not find you."),
  });

  return (
    <Screen bottom={<Button title="Save" onPress={handleSubmit((f) => save.mutate(f))} loading={save.isPending} disabled={!formState.isDirty} />}>
      <Header title="Edit profile" />
      <View style={{ alignItems: "center", gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change photo" onPress={() => photo.mutate()} disabled={photo.isPending}>
          <Avatar name={me?.name} src={me?.avatarUrl} size={96} />
          <View style={{ position: "absolute", right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.bg }}>
            <Camera size={16} color={colors.white} strokeWidth={1.75} />
          </View>
        </Pressable>
        <T v="small" tone="ink2">{photo.isPending ? "Uploading" : "Change photo"}</T>
      </View>
      <Controller control={control} name="name" render={({ field, fieldState }) => <Field label="Name" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} autoComplete="name" />} />
      <Controller control={control} name="email" render={({ field, fieldState }) => <Field label="Email (for receipts)" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />} />
      <Field label="Phone" value={me?.phone ?? ""} editable={false} hint="You log in with this number. To change it, contact support." />
      <List>
        <Row left={<MapPin size={20} color={colors.ink} strokeWidth={1.75} />} title="Home area" sub={me?.homeLat != null ? "Set. Used to show what is near you." : "Not set"} right={<T v="small" tone="accent">{locate.isPending ? "Finding you" : "Use my location"}</T>} onPress={() => locate.mutate()} />
      </List>
      {error && <T v="small" tone="danger" accessibilityRole="alert">{error}</T>}
    </Screen>
  );
}
