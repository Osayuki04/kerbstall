import { useMutation, useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ApiError } from "@plug/api-client";
import { Button, Header, Loading, Screen, T } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/stores/session";

const ROLE: Record<string, string> = { owner: "owner", manager: "manager", staff: "team member" };

/** Opened from a team invite (https://kerbstall.com/join/…). Sign in or create an account, then join the team. */
export default function Join() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { me, setMe, setMode, setBusiness } = useSession();
  const invite = useQuery({
    queryKey: ["invite", token],
    queryFn: () => unwrap(api.GET("/v1/staff-invites/{token}", { params: { path: { token } } })),
    retry: false,
  });
  const accept = useMutation({
    mutationFn: async () => {
      await unwrap(api.POST("/v1/staff-invites/{token}/accept", { params: { path: { token } } })).catch((e) => {
        if (e instanceof ApiError && e.code === "already-member") return null;
        throw e;
      });
      setMe(await unwrap(api.GET("/v1/me")));
    },
    onSuccess: () => {
      if (invite.data?.businessId) setBusiness(invite.data.businessId);
      setMode("business");
      router.replace("/(business)/(tabs)");
    },
  });

  if (invite.isLoading) return <Screen><Loading /></Screen>;
  const i = invite.data;
  if (!i)
    return (
      <Screen>
        <Header title="This invite link doesn't work" />
        <T tone="ink2">Check you have the whole link, or ask the business to invite you again.</T>
      </Screen>
    );
  if (i.status !== "open")
    return (
      <Screen>
        <Header title={i.status === "used" ? "This invite was already used" : "This invite has expired"} />
        <T tone="ink2">Ask {i.businessName} to send you a new one.</T>
      </Screen>
    );

  const next = `/join/${token}`;
  return (
    <Screen
      bottom={
        me ? (
          <Button testID="accept-invite" title={`Join ${i.businessName}`} onPress={() => accept.mutate()} loading={accept.isPending} />
        ) : (
          <>
            <Button testID="invite-sign-up" title="Create an account" onPress={() => router.push({ pathname: "/(auth)/sign-up", params: { next } })} />
            <Button title="I already have an account" kind="secondary" onPress={() => router.push({ pathname: "/(auth)/log-in", params: { next } })} />
          </>
        )
      }
    >
      <Header />
      <T v="caption" tone="ink2">Team invite</T>
      <T v="display">Join {i.businessName} on Kerbstall</T>
      <T tone="ink2">
        You're invited as {i.title ? `${i.title}, ` : ""}{ROLE[i.role ?? "staff"] ?? "team member"}. You'll see your bookings and calendar in the app.
      </T>
      {accept.isError && <T tone="danger" accessibilityRole="alert">{(accept.error as Error).message}</T>}
    </Screen>
  );
}
