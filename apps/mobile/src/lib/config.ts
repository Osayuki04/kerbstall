import { oauthProviders } from "@plug/api-client";
import Constants from "expo-constants";

export const config = {
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? (Constants.expoConfig?.extra?.apiUrl as string | undefined) ?? "http://localhost:8080",
  webUrl: process.env.EXPO_PUBLIC_WEB_URL ?? "https://kerbstall.com",
  /** Supabase Auth runs Google (and later Microsoft) sign-in; empty hides those buttons. */
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
  /** Which "Continue with" buttons to show, comma separated: google, azure (Microsoft). Google only for now. */
  oauthProviders: oauthProviders(process.env.EXPO_PUBLIC_OAUTH_PROVIDERS),
  stripeKey: process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "",
  supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? "admin@kerbstall.com",
};

export const webHost = () => config.webUrl.replace(/^https?:\/\//, "");
