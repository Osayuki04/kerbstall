import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { toE164 } from "@plug/api-client";
import { StepTop, errorText } from "@/components/biz";
import { Badge, Button, Field, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useBiz } from "@/lib/biz";
import { webHost } from "@/lib/config";
import { useOnboarding } from "@/stores/onboarding";
import { useSession } from "@/stores/session";

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "").slice(0, 30);

/** B03 Business details: name, booking link, phone, email and a short description. Creates the business. */
export default function Details() {
  const qc = useQueryClient();
  const draft = useOnboarding();
  const { me, setBusiness, setMode } = useSession();
  const biz = useBiz();
  const existing = biz.business?.status === "draft" ? biz.business : undefined;

  const [name, setName] = useState(existing?.name ?? "");
  const [slug, setSlug] = useState(existing?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!!existing);
  const [phone, setPhone] = useState(existing?.phone ?? me?.phone ?? "");
  const [email, setEmail] = useState(existing?.email ?? me?.email ?? "");
  const [bio, setBio] = useState(existing?.bio ?? "");
  const [debounced, setDebounced] = useState(slug);

  useEffect(() => { if (!slugTouched) setSlug(slugify(name)); }, [name, slugTouched]);
  useEffect(() => { const t = setTimeout(() => setDebounced(slug), 350); return () => clearTimeout(t); }, [slug]);

  const available = useQuery({
    queryKey: ["slug", debounced],
    queryFn: () => unwrap(api.GET("/v1/business/slug-available", { params: { query: { slug: debounced } } })) as Promise<{ available: boolean }>,
    enabled: debounced.length >= 3 && debounced !== existing?.slug,
  });
  const slugOk = slug === existing?.slug || (slug === debounced && available.data?.available === true);
  const e164 = toE164(phone, me?.country ?? "GB");
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const save = useMutation({
    mutationFn: async () => {
      const body = { name: name.trim(), slug, phone: e164!, email: email.trim().toLowerCase() };
      let id = existing?.id;
      if (id) {
        await unwrap(api.PATCH("/v1/business/{businessId}", { params: { path: { businessId: id } }, body: { ...body, bio, categories: draft.categories, setup: draft.setup } }));
      } else {
        const b = await unwrap(api.POST("/v1/business", { body: { ...body, type: draft.type, setup: draft.setup, categories: draft.categories, country: me?.country } }));
        id = b.id!;
        if (bio.trim()) await unwrap(api.PATCH("/v1/business/{businessId}", { params: { path: { businessId: id } }, body: { bio: bio.trim() } }));
      }
      if (!existing || existing.email !== body.email) await api.POST("/v1/business/{businessId}/verification/email/start", { params: { path: { businessId: id } } });
      if (!existing || existing.phone !== body.phone) await api.POST("/v1/business/{businessId}/verification/phone/start", { params: { path: { businessId: id } } });
      return id;
    },
    onSuccess: async (id) => {
      setBusiness(id);
      setMode("business");
      await qc.invalidateQueries({ queryKey: ["mine"] });
      router.push("/(business-onboarding)/location");
    },
  });

  return (
    <Screen bottom={<Button testID="details-continue" title="Continue" loading={save.isPending} disabled={!name.trim() || !slugOk || !e164 || !emailOk} onPress={() => save.mutate()} />}>
      <StepTop step={2} title="Your business" body="This is what clients see on your page." />
      <Field testID="biz-name" label="Business name" value={name} onChangeText={setName} placeholder="Ivy Hair Studio" autoCapitalize="words" maxLength={80} />
      <View style={{ gap: 6 }}>
        <Field
          testID="biz-slug"
          label="Booking link"
          value={slug}
          onChangeText={(v) => { setSlugTouched(true); setSlug(slugify(v)); }}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={30}
          hint={`${webHost()}/${slug || "yourname"}`}
        />
        {slug.length >= 3 && slug !== existing?.slug && (
          available.isFetching || slug !== debounced ? <T v="caption" tone="ink3">Checking</T>
            : available.data?.available ? <Badge label="Available" />
            : available.data ? <Badge kind="danger" label="Taken. Try another." /> : null
        )}
      </View>
      <Field testID="biz-phone" label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" error={phone && !e164 ? "Enter a full mobile number." : null} />
      <Field testID="biz-email" label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" hint="We send a code to confirm it." />
      <Field label="Describe what you do" value={bio} onChangeText={setBio} multiline maxLength={600} placeholder="Knotless braids, cornrows and locs in Birmingham." />
      {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
    </Screen>
  );
}
