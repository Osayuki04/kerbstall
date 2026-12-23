import type { ExpoConfig } from "expo/config";

const env = process.env.APP_ENV ?? "development";
const suffix = env === "production" ? "" : `.${env}`;

const config: ExpoConfig = {
  name: env === "production" ? "Plug" : `Plug (${env})`,
  slug: "plug",
  scheme: "plug",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  userInterfaceStyle: "light",
  backgroundColor: "#F7F5EF",
  ios: {
    bundleIdentifier: `to.plug.app${suffix}`,
    supportsTablet: false,
    associatedDomains: ["applinks:plug.to"],
    infoPlist: {
      NSLocationWhenInUseUsageDescription: "Plug uses your location to show businesses and food near you.",
      NSCameraUsageDescription: "Plug uses the camera for photos of your work and for identity checks.",
      NSPhotoLibraryUsageDescription: "Plug lets you add photos of your work, menu and business.",
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: `to.plug.app${suffix}`,
    adaptiveIcon: {
      backgroundColor: "#F7F5EF",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    permissions: ["ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION", "CAMERA", "POST_NOTIFICATIONS"],
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [{ scheme: "https", host: "plug.to" }],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  web: { output: "single", favicon: "./assets/images/favicon.png" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-sharing",
    ["expo-splash-screen", { backgroundColor: "#F7F5EF", image: "./assets/images/splash-icon.png", imageWidth: 76 }],
    ["expo-notifications", { color: "#4F6D35" }],
    ["expo-location", { locationWhenInUsePermission: "Plug uses your location to show businesses and food near you." }],
    ["expo-image-picker", { photosPermission: "Plug lets you add photos of your work, menu and business." }],
    ["@stripe/stripe-react-native", { merchantIdentifier: "merchant.to.plug", enableGooglePay: true }],
    "./plugins/with-stripe-android",
    ...(env === "e2e" ? ["./plugins/with-e2e-cleartext"] : []),
    [
      "expo-font",
      {
        fonts: [
          "@expo-google-fonts/dm-sans/400Regular/DMSans_400Regular.ttf",
          "@expo-google-fonts/dm-sans/500Medium/DMSans_500Medium.ttf",
          "@expo-google-fonts/dm-sans/600SemiBold/DMSans_600SemiBold.ttf",
          "@expo-google-fonts/dm-sans/700Bold/DMSans_700Bold.ttf",
        ],
      },
    ],
  ],
  experiments: { typedRoutes: true },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL,
    eas: { projectId: process.env.EAS_PROJECT_ID },
  },
};

export default config;
