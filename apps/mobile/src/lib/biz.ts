import { useQuery } from "@tanstack/react-query";
import { api, unwrap, type Schemas } from "./api";
import { useSession } from "@/stores/session";

export type Business = Schemas["BusinessDirectoryBusinessInfo"];
export type Membership = { business: Business; staffId: string; role: "owner" | "manager" | "staff"; permissions: Record<string, boolean> };

/** Businesses this person owns or works at. The first is used when they switch to business mode. */
export function useMine() {
  const me = useSession((s) => s.me);
  return useQuery({
    queryKey: ["mine"],
    queryFn: () => unwrap(api.GET("/v1/business/mine")) as unknown as Promise<Membership[]>,
    enabled: !!me,
  });
}

/**
 * The business the app is showing, with the signed-in person's role in it. `can()` mirrors the API's
 * BusinessAccess check, so screens hide what the API would refuse; the API still enforces it.
 */
export function useBiz() {
  const businessId = useSession((s) => s.businessId);
  const mine = useMine();
  const membership = mine.data?.find((m) => m.business.id === businessId);
  const business = useQuery({
    queryKey: ["biz", businessId],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}", { params: { path: { businessId: businessId! } } })),
    enabled: !!businessId,
    initialData: membership?.business,
  });
  const role = membership?.role ?? "staff";
  return {
    id: businessId!,
    business: business.data,
    loading: business.isLoading || mine.isLoading,
    refetch: business.refetch,
    role,
    /** The signed-in person's staff record in this business. */
    staffId: membership?.staffId,
    food: business.data?.tabs === "food",
    currency: business.data?.currency ?? "GBP",
    timezone: business.data?.timezone ?? "Europe/London",
    can: (permission: "own_calendar" | "all_bookings" | "payouts" | "edit_services") => role === "owner" || membership?.permissions?.[permission] === true,
    /** `{ path: { businessId } }`, merged with any other path params, for openapi-fetch calls. */
    p: <T extends Record<string, string>>(extra?: T) => ({ path: { businessId: businessId!, ...(extra ?? ({} as T)) } }),
  };
}

export type Verification = {
  summary: Schemas["GoLiveServiceVerificationSummary"];
  checks: Schemas["VerificationServiceVerificationView"][];
};

/** B09: required checks, their status, and what is still missing before the business can go live. */
export function useVerification(opts: { poll?: boolean } = {}) {
  const businessId = useSession((s) => s.businessId);
  return useQuery({
    queryKey: ["verification", businessId],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/verification", { params: { path: { businessId: businessId! } } })) as unknown as Promise<Verification>,
    enabled: !!businessId,
    refetchInterval: opts.poll ? 4000 : false,
  });
}

/** Status of one check type, e.g. "approved", "pending", "missing". */
export const checkStatus = (v: Verification | undefined, type: string) =>
  v?.summary.checks?.find((c) => c.type === type)?.status ?? "missing";

export type Accounts = {
  accounts: Schemas["PaymentServiceAccountView"][];
  allowedProviders: string[];
  country: string;
  cashEnabled: boolean;
};

/** B08, B37: payout accounts and which providers this country can use. */
export function useAccounts() {
  const businessId = useSession((s) => s.businessId);
  return useQuery({
    queryKey: ["accounts", businessId],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/payments/accounts", { params: { path: { businessId: businessId! } } })) as unknown as Promise<Accounts>,
    enabled: !!businessId,
  });
}

export const PROVIDER_LABEL: Record<string, string> = { stripe: "Stripe", paystack: "Paystack", flutterwave: "Flutterwave" };
