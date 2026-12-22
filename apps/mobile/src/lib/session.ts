import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Platform } from "react-native";
import { config } from "./config";

/**
 * Phone OTP sign-in. Supabase in staging and production; the API's local stand-in (code 000000) in development.
 * Tokens live in the Keychain / Keystore through expo-secure-store and are never logged.
 */
const KEY = "plug.session";

const secure = {
  getItem: (k: string) => (Platform.OS === "web" ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  setItem: (k: string, v: string) => (Platform.OS === "web" ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  removeItem: (k: string) => (Platform.OS === "web" ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
};

let supabase: SupabaseClient | null = null;
function sb(): SupabaseClient {
  supabase ??= createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { storage: secure, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  return supabase;
}

function expiry(token: string): number {
  try {
    const part = token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/");
    return (JSON.parse(globalThis.atob(part)).exp as number) * 1000;
  } catch {
    return Date.now() + 3600_000;
  }
}

export async function getToken(): Promise<string | null> {
  if (config.authMode === "supabase") return (await sb().auth.getSession()).data.session?.access_token ?? null;
  const raw = await secure.getItem(KEY);
  if (!raw) return null;
  const s = JSON.parse(raw) as { token: string; exp: number };
  return s.exp > Date.now() + 30_000 ? s.token : null;
}

export async function sendCode(phone: string, channel: "sms" | "whatsapp" = "sms"): Promise<void> {
  if (config.authMode === "supabase") {
    const { error } = await sb().auth.signInWithOtp({ phone, options: { channel } });
    if (error) throw new Error(error.message);
    return;
  }
  const res = await fetch(`${config.apiUrl}/v1/dev/auth/otp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
  if (!res.ok) throw new Error("We could not send a code to that number");
}

export async function verifyCode(phone: string, code: string): Promise<void> {
  if (config.authMode === "supabase") {
    const { error } = await sb().auth.verifyOtp({ phone, token: code, type: "sms" });
    if (error) throw new Error("That code is not right");
    return;
  }
  const res = await fetch(`${config.apiUrl}/v1/dev/auth/verify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, code }) });
  if (!res.ok) throw new Error("That code is not right");
  const { access_token } = (await res.json()) as { access_token: string };
  await secure.setItem(KEY, JSON.stringify({ token: access_token, exp: expiry(access_token) }));
}

export async function clearSession(): Promise<void> {
  if (config.authMode === "supabase") await sb().auth.signOut();
  await secure.removeItem(KEY);
}
