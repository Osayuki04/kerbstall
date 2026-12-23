import { router } from "expo-router";
import { useEffect } from "react";
import { Loading } from "@/components/ui";

/**
 * Google and Microsoft sign-in come back on plug://auth-callback. The sign-in screen that opened the browser reads the
 * token and moves on; this route only stops the deep link from landing on "not found", then steps back.
 */
export default function AuthCallback() {
  useEffect(() => {
    const t = setTimeout(() => (router.canGoBack() ? router.back() : router.replace("/")), 1500);
    return () => clearTimeout(t);
  }, []);
  return <Loading label="Signing you in" />;
}
