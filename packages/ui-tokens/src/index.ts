/** Plug design tokens (Figma 00 Foundations). Shared by the mobile app and the web app. */

export const colors = {
  bg: "#F7F5EF",
  white: "#FFFFFF",
  ink: "#1B1D18",
  ink2: "#62665D",
  ink3: "#9A9D93",
  line: "#E7E3D8",
  green: "#4F6D35",
  greenDark: "#3A5226",
  tint: "#EDF0E4",
  cream: "#F1ECDF",
  dark: "#1F2A18",
  danger: "#A3412E",
  dangerTint: "#F6E6E1",
  warning: "#8A6A1F",
  warningTint: "#F5EDD8",
} as const;

export type ColorName = keyof typeof colors;

export const fontFamily = {
  regular: "DMSans_400Regular",
  medium: "DMSans_500Medium",
  semibold: "DMSans_600SemiBold",
  bold: "DMSans_700Bold",
  web: "'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
} as const;

export interface TypeStyle {
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "500" | "600" | "700";
  letterSpacing?: number;
}

export const type = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: "700", letterSpacing: -0.8 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "600" },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 22, fontWeight: "400" },
  bodyMedium: { fontSize: 15, lineHeight: 22, fontWeight: "500" },
  small: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
} as const satisfies Record<string, TypeStyle>;

export type TypeName = keyof typeof type;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999, card: 16, button: 12, input: 12, chip: 17 } as const;

export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48 } as const;

export const size = {
  button: 52,
  input: 52,
  chip: 34,
  avatar: 44,
  tabBar: 64,
  icon: 22,
  iconStroke: 1.75,
} as const;

/** The only gradient allowed: a dark scrim over photos so text stays readable. */
export const photoScrim = ["rgba(31,42,24,0)", "rgba(31,42,24,0.72)"] as const;

export const tabs = {
  customer: ["Home", "Explore", "Bookings", "Inbox", "Account"],
  businessServices: ["Today", "Calendar", "Clients", "Site", "Money"],
  businessFood: ["Today", "Orders", "Stock", "Site", "Money"],
} as const;

/** Site brand colours offered on the free plan (no pinks). */
export const brandPalette = {
  Green: "#4F6D35",
  Forest: "#3A5226",
  Ink: "#1B1D18",
  Clay: "#9A5A3C",
  Ocean: "#2E5E6E",
  Ochre: "#A0782C",
} as const;
