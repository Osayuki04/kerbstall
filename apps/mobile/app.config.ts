import type { ExpoConfig } from "expo/config";

const env = process.env.APP_ENV ?? "development";
const suffix = env === "production" ? "" : `.${env}`;

const config: ExpoConfig = {
  name: env === "production" ? "Kerbstall" : `Kerbstall (${env})`,
  slug: "plug",
  scheme: "plug",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  userInterfaceStyle: "light",
  backgroundColor: "#FFFFFF",
  ios: {
    bundleIdentifier: `to.plug.app${suffix}`,
    supportsTablet: false,
    associatedDomains: ["applinks:kerbstall.com"],
    infoPlist: {
      NSLocationWhenInUseUsageDescription: "Kerbstall uses your location to show businesses and food near you.",
      NSCameraUsageDescription: "Kerbstall uses the camera for photos of your work and for identity checks.",
      NSPhotoLibraryUsageDescription: "Kerbstall lets you add photos of your work, menu and business.",
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: `to.plug.app${suffix}`,
    adaptiveIcon: {
      backgroundColor: "#FFFFFF",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    permissions: ["ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION", "CAMERA", "POST_NOTIFICATIONS"],
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [{ scheme: "https", host: "kerbstall.com" }],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  web: { output: "single", favicon: "./assets/images/favicon.png" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-sharing",
    ["expo-splash-screen", { backgroundColor: "#FFFFFF", image: "./assets/images/splash-icon.png", imageWidth: 76 }],
    ["expo-notifications", { color: "#0B0B0B" }],
    ["expo-location", { locationWhenInUsePermission: "Kerbstall uses your location to show businesses and food near you." }],
    ["expo-image-picker", { photosPermission: "Kerbstall lets you add photos of your work, menu and business." }],
    ["@stripe/stripe-react-native", { merchantIdentifier: "merchant.to.plug", enableGooglePay: true }],
    "./plugins/with-stripe-android",
    ...(env === "e2e" ? ["./plugins/with-e2e-cleartext"] : []),
    [
      "expo-font",
      {
        fonts: [
          "@expo-google-fonts/geist/400Regular/Geist_400Regular.ttf",
          "@expo-google-fonts/geist/500Medium/Geist_500Medium.ttf",
          "@expo-google-fonts/geist/600SemiBold/Geist_600SemiBold.ttf",
          "@expo-google-fonts/geist/700Bold/Geist_700Bold.ttf",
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
