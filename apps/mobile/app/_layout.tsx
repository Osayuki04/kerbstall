import { DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold, useFonts } from "@expo-google-fonts/dm-sans";
import { StripeProvider } from "@stripe/stripe-react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState, type ReactNode } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ApiError } from "@plug/api-client";
import { colors } from "@plug/ui-tokens";
import { api, unwrap } from "@/lib/api";
import { config } from "@/lib/config";
import { auth } from "@/lib/session";
import { listenForTaps, registerForPush, setUpCategories } from "@/notifications";
import { useSession } from "@/stores/session";

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2 },
  },
});

function Payments({ children }: { children: ReactNode }) {
  if (!config.stripeKey) return <>{children}</>;
  return (
    <StripeProvider publishableKey={config.stripeKey} merchantIdentifier="merchant.to.plug" urlScheme="plug">
      <>{children}</>
    </StripeProvider>
  );
}

export default function RootLayout() {
  const [fonts] = useFonts({ DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold });
  const [booted, setBooted] = useState(false);
  const { hydrate, setMe } = useSession();

  useEffect(() => {
    (async () => {
      await hydrate();
      if (await auth.isSignedIn()) {
        try {
          setMe(await unwrap(api.GET("/v1/me")));
          void registerForPush().catch(() => undefined);
        } catch {
          setMe(null);
        }
      }
      await setUpCategories().catch(() => undefined);
      setBooted(true);
    })();
    return listenForTaps();
  }, [hydrate, setMe]);

  useEffect(() => {
    if (fonts && booted) void SplashScreen.hideAsync();
  }, [fonts, booted]);

  if (!fonts || !booted) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <Payments>
            <StatusBar style="dark" />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: "slide_from_right" }} />
          </Payments>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
