import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Camera } from "lucide-react-native";
import { toE164 } from "@plug/api-client";
import { errorText, showError } from "@/components/biz";
import { Avatar, Button, Field, Header, Photo, Screen, T, colors } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { webHost } from "@/lib/config";
import { pickAndUpload } from "@/lib/upload";

/** Business details (from B24): name, link, description, contact, logo and cover photo. */
export default function Details() {
  const { business, p, refetch } = useBiz();
  const [f, setF] = useState({ name: "", slug: "", bio: "", phone: "", email: "", instagram: "", logoUrl: "", coverUrl: "" });
  useEffect(() => {
    if (business) setF({ name: business.name ?? "", slug: business.slug ?? "", bio: business.bio ?? "", phone: business.phone ?? "", email: business.email ?? "", instagram: business.instagram ?? "", logoUrl: business.logoUrl ?? "", coverUrl: business.coverUrl ?? "" });
  }, [business]);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const e164 = toE164(f.phone, business?.country ?? "GB");
  const save = useMutation({
    mutationFn: () => unwrap(api.PATCH("/v1/business/{businessId}", { params: p(), body: { ...f, phone: e164 ?? undefined, slug: f.slug.toLowerCase() } })),
    onSuccess: async () => { await refetch(); router.back(); },
  });
  const upload = (k: "logoUrl" | "coverUrl") => async () => {
    try { const up = await pickAndUpload("business_photo", { square: k === "logoUrl" }); if (up) setF({ ...f, [k]: up.url }); } catch (e) { showError(e); }
  };
  return (
    <Screen bottom={<Button title="Save" disabled={!f.name.trim() || !e164} loading={save.isPending} onPress={() => save.mutate()} />}>
      <Header title="Business details" />
      <Pressable accessibilityRole="button" accessibilityLabel="Change cover photo" onPress={upload("coverUrl")}>
        <Photo uri={f.coverUrl || null} height={130} radius={14} />
        <View style={{ position: "absolute", right: 10, bottom: 10, backgroundColor: colors.white, borderRadius: 16, padding: 6 }}><Camera size={18} color={colors.ink} strokeWidth={1.75} /></View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Change logo" onPress={upload("logoUrl")} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={f.name} src={f.logoUrl || null} size={56} />
        <T v="small" tone="accent">Change logo</T>
      </Pressable>
      <Field label="Business name" value={f.name} onChangeText={set("name")} />
      <Field label="Booking link" value={f.slug} onChangeText={set("slug")} autoCapitalize="none" hint={`${webHost()}/${f.slug}. Changing it breaks links you've already shared.`} />
      <Field label="About" value={f.bio} onChangeText={set("bio")} multiline maxLength={600} />
      <Field label="Phone" value={f.phone} onChangeText={set("phone")} keyboardType="phone-pad" error={f.phone && !e164 ? "Enter a full number." : null} />
      <Field label="Email" value={f.email} onChangeText={set("email")} keyboardType="email-address" autoCapitalize="none" />
      <Field label="Instagram" value={f.instagram} onChangeText={set("instagram")} autoCapitalize="none" placeholder="@yourname" />
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
    </Screen>
  );
}
