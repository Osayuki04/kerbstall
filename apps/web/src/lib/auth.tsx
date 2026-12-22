"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createPlugClient, unwrap, type PlugClient, type Schemas } from "@plug/api-client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { config } from "./config";

/**
 * Phone sign-in for guests, business owners and admins.
 * In production this is Supabase phone OTP. Locally (NEXT_PUBLIC_AUTH_MODE=dev) the API's stand-in accepts 000000.
 * The access token lives in memory and localStorage only; it is never put in a URL or logged.
 */
const STORAGE_KEY = "plug.session";

interface Session {
  token: string;
  expiresAt: number;
}

let supabase: SupabaseClient | null = null;
function getSupabase(): SupabaseClient {
  if (!supabase) supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { persistSession: true } });
  return supabase;
}

function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const s = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Session | null;
    return s && s.expiresAt > Date.now() + 30_000 ? s : null;
  } catch {
    return null;
  }
}

function jwtExpiry(token: string): number {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/")));
    return (payload.exp as number) * 1000;
  } catch {
    return Date.now() + 60 * 60 * 1000;
  }
}

async function currentToken(): Promise<string | null> {
  if (config.authMode === "supabase") {
    const { data } = await getSupabase().auth.getSession();
    return data.session?.access_token ?? null;
  }
  return readSession()?.token ?? null;
}

export async function sendCode(phone: string): Promise<void> {
  if (config.authMode === "supabase") {
    const { error } = await getSupabase().auth.signInWithOtp({ phone });
    if (error) throw new Error(error.message);
    return;
  }
  const res = await fetch(`${config.apiUrl}/v1/dev/auth/otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone }),
  });
  if (!res.ok) throw new Error("We could not send a code to that number");
}

export async function verifyCode(phone: string, code: string): Promise<void> {
  if (config.authMode === "supabase") {
    const { error } = await getSupabase().auth.verifyOtp({ phone, token: code, type: "sms" });
    if (error) throw new Error("That code is not right");
    return;
  }
  const res = await fetch(`${config.apiUrl}/v1/dev/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone, code }),
  });
  if (!res.ok) throw new Error("That code is not right");
  const body = (await res.json()) as { access_token: string };
  const session: Session = { token: body.access_token, expiresAt: jwtExpiry(body.access_token) };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

async function clearSession(): Promise<void> {
  if (config.authMode === "supabase") await getSupabase().auth.signOut();
  window.localStorage.removeItem(STORAGE_KEY);
}

type Me = Schemas["UserServiceMeView"];

interface AuthState {
  api: PlugClient;
  me: Me | null;
  loading: boolean;
  signedIn: boolean;
  refresh: () => Promise<Me | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const api = useMemo(
    () =>
      createPlugClient({
        baseUrl: config.apiUrl,
        getToken: currentToken,
        onUnauthorized: () => {
          setMe(null);
        },
      }),
    [],
  );

  const refresh = useCallback(async () => {
    const token = await currentToken();
    if (!token) {
      setMe(null);
      setLoading(false);
      return null;
    }
    try {
      const m = await unwrap(api.GET("/v1/me"));
      setMe(m);
      return m;
    } catch {
      setMe(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signOut = useCallback(async () => {
    await clearSession();
    setMe(null);
  }, []);

  return (
    <AuthContext.Provider value={{ api, me, loading, signedIn: me !== null, refresh, signOut }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth needs AuthProvider");
  return ctx;
}
