/** Runtime settings. NEXT_PUBLIC_ values are inlined at build time; the rest are read on the server only. */
export const config = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080",
  webUrl: process.env.NEXT_PUBLIC_WEB_URL ?? "http://localhost:3000",
  authMode: (process.env.NEXT_PUBLIC_AUTH_MODE ?? "dev") as "dev" | "supabase",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  stripeKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "",
};

/** The API address the Next server uses (a container name inside Docker, localhost otherwise). */
export function serverApiUrl(): string {
  return process.env.API_INTERNAL_URL ?? config.apiUrl;
}

export function webHost(): string {
  return config.webUrl.replace(/^https?:\/\//, "");
}
