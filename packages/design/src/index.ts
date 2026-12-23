/**
 * Kerbstall design system: black and white. Shared by the app (React Native) and the web (via tokens.css).
 * Colour comes from photos, from a business's own colour on its own site, and from red for errors.
 * See DESIGN.md at the repo root.
 */

export const colors = {
  /** Page ground. */
  bg: "#FFFFFF",
  white: "#FFFFFF",
  /** Quiet fill: inputs at rest, grouped blocks, image placeholders, selected rows. */
  surface: "#F4F4F3",
  /** A step darker than surface: pressed rows, skeletons, tracks. */
  surface2: "#EAEAE8",
  ink: "#0B0B0B",
  /** Secondary text: 7.4:1 on white. */
  ink2: "#4F4F4D",
  /** Tertiary text and icons: 5.3:1 on white, 4.9:1 on surface. */
  ink3: "#6B6B69",
  line: "#E4E4E2",
  lineStrong: "#CFCFCC",
  /** Primary actions, selection and focus. */
  accent: "#0B0B0B",
  accentPressed: "#2A2A28",
  /** Inverse ground: the business sidebar, toasts, photo captions. */
  inverse: "#0B0B0B",
  inverse2: "#1C1C1B",
  onInverse: "#FFFFFF",
  onInverse2: "#A9A9A6",
  danger: "#B42318",
  dangerTint: "#FCEDEB",
  warning: "#7A4A00",
  warningTint: "#FBF2E1",
} as const;

export type ColorName = keyof typeof colors;

/** One family. Geist on both platforms; the app loads it with @expo-google-fonts/geist. */
export const fontFamily = {
  regular: "Geist_400Regular",
  medium: "Geist_500Medium",
  semibold: "Geist_600SemiBold",
  bold: "Geist_700Bold",
  web: "var(--font-geist), 'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif",
} as const;

export interface TypeStyle {
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "500" | "600" | "700";
  letterSpacing?: number;
}

/** A 1.2 scale for screens people operate; `hero` is for business names and the marketplace front. */
export const type = {
  hero: { fontSize: 40, lineHeight: 44, fontWeight: "600", letterSpacing: -1.4 },
  display: { fontSize: 30, lineHeight: 34, fontWeight: "600", letterSpacing: -0.9 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "600", letterSpacing: -0.5 },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: "600", letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 22, fontWeight: "400" },
  bodyMedium: { fontSize: 15, lineHeight: 22, fontWeight: "500" },
  small: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
} as const satisfies Record<string, TypeStyle>;

export type TypeName = keyof typeof type;

/** Cards 14, controls 10, pills only for chips, tags and avatars. */
export const radius = { sm: 6, md: 10, lg: 14, pill: 999, card: 14, button: 10, input: 10, chip: 999 } as const;

export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;

export const size = {
  button: 50,
  buttonSmall: 38,
  input: 50,
  chip: 34,
  avatar: 44,
  tabBar: 60,
  icon: 22,
  iconStroke: 1.6,
} as const;

/** Motion: short and state-only. */
export const motion = { fast: 120, base: 180, ease: "cubic-bezier(0.2, 0, 0, 1)" } as const;

/** The only gradient allowed: a scrim over photos so white text stays readable. */
export const photoScrim = ["rgba(0,0,0,0)", "rgba(0,0,0,0.64)"] as const;

export const tabs = {
  customer: ["Home", "Explore", "Bookings", "Inbox", "Account"],
  businessServices: ["Today", "Calendar", "Clients", "Site", "Money"],
  businessFood: ["Today", "Orders", "Stock", "Site", "Money"],
} as const;

/** Colours a business may give its own site. Black is the default; the rest are deep enough for white text. */
export const brandPalette = {
  Black: "#0B0B0B",
  Forest: "#2F4A2A",
  Clay: "#9A4F32",
  Ocean: "#1F4E63",
  Plum: "#5B2A4E",
  Ochre: "#8A6418",
} as const;
