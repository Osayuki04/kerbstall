import createClient, { type Middleware } from "openapi-fetch";
import type { components, paths } from "./schema";

export type { paths, components };
export type Schemas = components["schemas"];

export * from "./site";

/** RFC 7807 problem detail as returned by the API, with Kerbstall's `code` extension. */
export interface Problem {
  type?: string;
  title?: string;
  status: number;
  detail?: string;
  code?: string;
  errors?: Record<string, string>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly problem: Problem;

  constructor(problem: Problem) {
    super(problem.detail ?? problem.title ?? `Request failed (${problem.status})`);
    this.name = "ApiError";
    this.status = problem.status;
    this.code = problem.code;
    this.problem = problem;
  }
}

/** Routes that take money or create something once: each call carries an Idempotency-Key (kept 24h by the API). */
const IDEMPOTENT = [
  /^\/v1\/bookings$/,
  /^\/v1\/bookings\/[^/]+\/pay$/,
  /^\/v1\/orders$/,
  /^\/v1\/orders\/[^/]+\/pay$/,
  /^\/v1\/packages\/[^/]+\/purchase$/,
  /^\/v1\/membership-plans\/[^/]+\/subscribe$/,
  /^\/v1\/business\/[^/]+\/(orders|bookings|payments)\/[^/]+\/refund$/,
];

export function newIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

export interface PlugClientOptions {
  baseUrl: string;
  /** Current Supabase access token, or null when signed out. */
  getToken?: () => Promise<string | null> | string | null;
  /** Called once when the API answers 401, so the app can refresh the session or sign out. */
  onUnauthorized?: () => void;
  fetch?: typeof fetch;
}

export function createPlugClient(options: PlugClientOptions) {
  const client = createClient<paths>({ baseUrl: options.baseUrl, fetch: options.fetch });

  const middleware: Middleware = {
    async onRequest({ request }) {
      const token = options.getToken ? await options.getToken() : null;
      if (token) request.headers.set("Authorization", `Bearer ${token}`);
      const path = new URL(request.url).pathname;
      if (request.method === "POST" && !request.headers.has("Idempotency-Key") && IDEMPOTENT.some((r) => r.test(path))) {
        request.headers.set("Idempotency-Key", newIdempotencyKey());
      }
      // Headers are set in place. Returning nothing means "unchanged": returning the object makes openapi-fetch
      // check it with instanceof, which fails on React Native, whose fetch objects are not the global classes.
      return undefined;
    },
    async onResponse({ response }) {
      if (response.status === 401) options.onUnauthorized?.();
      return undefined;
    },
  };
  client.use(middleware);
  return client;
}

export type PlugClient = ReturnType<typeof createPlugClient>;

/** Unwraps an openapi-fetch result: returns data or throws ApiError with the problem detail. */
export async function unwrap<T>(promise: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await promise;
  if (error !== undefined || !response.ok) {
    const p = (error ?? {}) as Partial<Problem>;
    throw new ApiError({ ...p, status: response.status } as Problem);
  }
  return data as T;
}

/** Money in minor units to a display string, matching the API's own labels ("£12.50", "£12", "₦9,000"). */
export function formatMoney(minor: number, currency: string): string {
  const symbols: Record<string, string> = { GBP: "£", NGN: "₦", GHS: "GH₵" };
  const symbol = symbols[currency] ?? `${currency} `;
  const whole = currency !== "GBP" || minor % 100 === 0;
  const value = minor / 100;
  const text = value.toLocaleString("en-GB", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
  return `${minor < 0 ? "-" : ""}${symbol}${text.replace("-", "")}`;
}

export { money, when, time, dayLabel, duration, initials, toE164 } from "./format";
export { locatePostcode } from "./geo";
export { createAuthSession, oauthProviders, oauthUrl, tokenFromRedirect, type OAuthProvider, usernameProblem, passwordProblem, type AuthSession, type Session, type SessionStore, type SignUpInput, type Tokens } from "./auth";
