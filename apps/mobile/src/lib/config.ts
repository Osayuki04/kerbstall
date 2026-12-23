import Constants from "expo-constants";

export const config = {
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? (Constants.expoConfig?.extra?.apiUrl as string | undefined) ?? "http://localhost:8080",
  webUrl: process.env.EXPO_PUBLIC_WEB_URL ?? "https://plug.to",
  /** Supabase Auth runs Google and Microsoft sign-in; empty hides those buttons. */
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
  stripeKey: process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "",
  supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? "help@plug.to",
};

export const webHost = () => config.webUrl.replace(/^https?:\/\//, "");
