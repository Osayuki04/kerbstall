"use client";

import { createAuthSession, createPlugClient, unwrap, type AuthSession, type PlugClient, type Schemas, type SignUpInput } from "@plug/api-client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { config } from "./config";

/**
 * Username and password sign-in for customers, business owners and admins, against the Kerbstall API.
 * Tokens live in localStorage only; they are never put in a URL or logged.
 */
const STORAGE_KEY = "plug.auth";

let session: AuthSession | null = null;
export function authSession(): AuthSession {
  session ??= createAuthSession({
    baseUrl: config.apiUrl,
    store: {
      get: () => (typeof window === "undefined" ? null : window.localStorage.getItem(STORAGE_KEY)),
      set: (v) => window.localStorage.setItem(STORAGE_KEY, v),
      remove: () => window.localStorage.removeItem(STORAGE_KEY),
    },
    lock: <T,>(fn: () => Promise<T>): Promise<T> =>
      typeof navigator !== "undefined" && navigator.locks ? (navigator.locks.request("plug.auth.refresh", fn) as Promise<T>) : fn(),
  });
  return session;
}

type Me = Schemas["UserServiceMeView"];

interface AuthState {
  api: PlugClient;
  me: Me | null;
  loading: boolean;
  signedIn: boolean;
  refresh: () => Promise<Me | null>;
  signIn: (login: string, password: string) => Promise<Me | null>;
  signUp: (input: SignUpInput) => Promise<Me | null>;
  signInWithSupabase: (token: string) => Promise<Me | null>;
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
        getToken: () => authSession().accessToken(),
        onUnauthorized: () => {
          void authSession().handleUnauthorized();
        },
      }),
    [],
  );

  const refresh = useCallback(async () => {
    if (!(await authSession().isSignedIn())) {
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
    const off = authSession().onChange((signedIn) => {
      if (!signedIn) setMe(null);
    });
    // Another tab signed in, signed out or refreshed.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      authSession().reload();
      if ((e.oldValue === null) !== (e.newValue === null)) void refresh();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      off();
      window.removeEventListener("storage", onStorage);
    };
  }, [refresh]);

  const signIn = useCallback(
    async (login: string, password: string) => {
      await authSession().signIn(login, password);
      return refresh();
    },
    [refresh],
  );

  const signUp = useCallback(
    async (input: SignUpInput) => {
      await authSession().signUp(input);
      return refresh();
    },
    [refresh],
  );

  const signInWithSupabase = useCallback(
    async (token: string) => {
      await authSession().signInWithSupabase(token);
      return refresh();
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    await authSession().signOut();
    setMe(null);
  }, []);

  return (
    <AuthContext.Provider value={{ api, me, loading, signedIn: me !== null, refresh, signIn, signUp, signInWithSupabase, signOut }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth needs AuthProvider");
  return ctx;
}
