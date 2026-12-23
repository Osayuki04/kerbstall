import { ApiError, type Problem } from "./index";

/**
 * Username and password sign-in against the Kerbstall API, shared by web and mobile.
 *
 * The access token (15 minutes) and the refresh token (30 days) are kept in the store the app gives: localStorage on
 * the web, the Keychain / Keystore on a phone. `accessToken()` refreshes a minute before expiry, and only once at a
 * time, because the API replaces the refresh token on every use and treats a second use as theft.
 */
export interface SessionStore {
  get(): Promise<string | null> | string | null;
  set(value: string): Promise<void> | void;
  remove(): Promise<void> | void;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Epoch milliseconds. */
  accessExpiresAt: number;
  userId: string;
}

export interface Tokens {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresIn: number;
  userId: string;
}

export interface SignUpInput {
  username: string;
  email: string;
  password: string;
  name?: string;
  country?: "GB" | "NG" | "GH";
  defaultMode?: "customer" | "business";
}

export interface AuthSessionOptions {
  baseUrl: string;
  store: SessionStore;
  fetch?: typeof fetch;
  now?: () => number;
  /**
   * Runs the refresh under a lock shared by every tab (navigator.locks on the web), so two tabs never spend the same
   * refresh token: the second tab finds the first one's new token in the store and uses that.
   */
  lock?: <T>(fn: () => Promise<T>) => Promise<T>;
}

const SKEW_MS = 60_000;

export function createAuthSession(options: AuthSessionOptions) {
  const now = options.now ?? (() => Date.now());
  const doFetch = (input: string, init: RequestInit) => (options.fetch ?? globalThis.fetch)(input, init);
  const listeners = new Set<(signedIn: boolean) => void>();
  let cached: Session | null | undefined;
  let refreshing: Promise<Session | null> | null = null;

  async function load(): Promise<Session | null> {
    if (cached !== undefined) return cached;
    try {
      const raw = await options.store.get();
      cached = raw ? (JSON.parse(raw) as Session) : null;
    } catch {
      cached = null;
    }
    return cached;
  }

  async function save(s: Session | null) {
    const was = (await load()) !== null;
    cached = s;
    if (s) await options.store.set(JSON.stringify(s));
    else await options.store.remove();
    if (was !== (s !== null)) listeners.forEach((l) => l(s !== null));
  }

  async function post<T>(path: string, body: unknown, token?: string): Promise<T> {
    const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    let res: Response;
    try {
      res = await doFetch(`${options.baseUrl}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
    } catch {
      throw new ApiError({ status: 0, code: "offline", detail: "We could not reach Kerbstall. Check your connection and try again." });
    }
    const text = await res.text();
    const data = text ? (JSON.parse(text) as unknown) : undefined;
    if (!res.ok) throw new ApiError({ ...((data ?? {}) as Partial<Problem>), status: res.status } as Problem);
    return data as T;
  }

  async function adopt(t: Tokens): Promise<Session> {
    const s: Session = {
      accessToken: t.accessToken,
      refreshToken: t.refreshToken,
      accessExpiresAt: now() + t.expiresIn * 1000,
      userId: t.userId,
    };
    await save(s);
    return s;
  }

  async function refresh(): Promise<Session | null> {
    const run = async (): Promise<Session | null> => {
      // Another tab may have refreshed while we waited for the lock.
      cached = undefined;
      const s = await load();
      if (!s) return null;
      if (s.accessExpiresAt - SKEW_MS > now()) return s;
      try {
        return await adopt(await post<Tokens>("/v1/auth/refresh", { refreshToken: s.refreshToken }));
      } catch (e) {
        // Offline or the API is down: keep the session and try again later. Anything else means signed out.
        if (e instanceof ApiError && (e.status === 0 || e.status >= 500 || e.status === 429)) return null;
        await save(null);
        return null;
      }
    };
    refreshing ??= (options.lock ? options.lock(run) : run()).finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  return {
    /** A valid access token, refreshed when close to expiry, or null when signed out. */
    async accessToken(): Promise<string | null> {
      const s = await load();
      if (!s) return null;
      if (s.accessExpiresAt - SKEW_MS > now()) return s.accessToken;
      const next = await refresh();
      return next?.accessToken ?? null;
    },
    async isSignedIn(): Promise<boolean> {
      return (await load()) !== null;
    },
    async signIn(login: string, password: string): Promise<Session> {
      return adopt(await post<Tokens>("/v1/auth/sign-in", { login: login.trim(), password }));
    },
    async signUp(input: SignUpInput): Promise<Session> {
      return adopt(await post<Tokens>("/v1/auth/sign-up", { ...input, username: input.username.trim(), email: input.email.trim() }));
    },
    /** Trades a Supabase access token (from Google or Microsoft sign-in) for a Kerbstall session. */
    async signInWithSupabase(supabaseAccessToken: string): Promise<Session> {
      return adopt(await post<Tokens>("/v1/auth/oauth", { supabaseAccessToken }));
    },
    /** Ends this sign-in on the API too. Never throws: being offline still signs you out here. */
    async signOut(): Promise<void> {
      const s = await load();
      await save(null);
      if (s) await post("/v1/auth/sign-out", { refreshToken: s.refreshToken }).catch(() => undefined);
    },
    async forgotPassword(email: string): Promise<void> {
      await post("/v1/auth/password/forgot", { email: email.trim() });
    },
    async resetPassword(token: string, password: string): Promise<void> {
      await post("/v1/auth/password/reset", { token, password });
    },
    async changePassword(currentPassword: string, newPassword: string): Promise<void> {
      const token = await this.accessToken();
      if (!token) throw new ApiError({ status: 401, code: "signed-out", detail: "Sign in again" });
      await adopt(await post<Tokens>("/v1/me/password", { currentPassword, newPassword }, token));
    },
    /** The API said 401 to a request: try one refresh; drop the session if that fails. */
    async handleUnauthorized(): Promise<void> {
      const s = await load();
      if (!s) return;
      // Mark the stored access token as spent so the refresh goes ahead.
      await options.store.set(JSON.stringify({ ...s, accessExpiresAt: 0 }));
      await refresh();
    },
    /** Forget what is cached and read the store again (another tab changed it). */
    reload(): void {
      cached = undefined;
    },
    onChange(listener: (signedIn: boolean) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type AuthSession = ReturnType<typeof createAuthSession>;

export type OAuthProvider = "google" | "azure";

/** Reads a comma-separated provider list ("google,azure"); unknown names are dropped. Unset means Google only. */
export function oauthProviders(raw: string | undefined): OAuthProvider[] {
  const known: OAuthProvider[] = ["google", "azure"];
  const wanted = (raw ?? "google").split(",").map((p) => p.trim().toLowerCase());
  return known.filter((p) => wanted.includes(p));
}

/** Where to send someone to sign in with Google or Microsoft through Supabase Auth. */
export function oauthUrl(supabaseUrl: string, provider: OAuthProvider, redirectTo: string): string {
  const q = new URLSearchParams({ provider, redirect_to: redirectTo });
  if (provider === "azure") q.set("scopes", "email");
  return `${supabaseUrl.replace(/\/$/, "")}/auth/v1/authorize?${q.toString()}`;
}

/** Reads what Supabase put on the redirect: an access token, or the reason it failed. */
export function tokenFromRedirect(url: string): { token: string } | { error: string } {
  const hash = url.includes("#") ? url.slice(url.indexOf("#") + 1) : "";
  const query = url.includes("?") ? url.slice(url.indexOf("?") + 1).split("#")[0] : "";
  const h = new URLSearchParams(hash);
  const q = new URLSearchParams(query ?? "");
  const token = h.get("access_token");
  if (token) return { token };
  const error = h.get("error_description") ?? q.get("error_description") ?? h.get("error") ?? q.get("error");
  return { error: error ?? "Sign-in was cancelled" };
}

/** Client-side checks that match the API, so people see problems before they submit. */
export function usernameProblem(raw: string): string | null {
  const u = raw.trim().replace(/^@/, "").toLowerCase();
  if (u.length < 3) return "At least 3 characters";
  if (u.length > 30) return "At most 30 characters";
  if (!/^[a-z0-9][a-z0-9_.]*$/.test(u)) return "Letters, numbers, dots and underscores, starting with a letter or number";
  return null;
}

export function passwordProblem(password: string, username = "", email = ""): string | null {
  if (password.length < 8) return "Use at least 8 characters";
  if (new TextEncoder().encode(password).length > 72) return "Use at most 72 characters";
  const lower = password.toLowerCase();
  const u = username.trim().replace(/^@/, "").toLowerCase();
  if ((u && lower.includes(u)) || (email && lower === email.trim().toLowerCase())) return "Don't use your username or email";
  if (new Set(password).size < 4) return "That password is too easy to guess";
  return null;
}
