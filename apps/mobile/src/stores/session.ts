import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Schemas } from "@plug/api-client";

type Me = Schemas["UserServiceMeView"];
export type Mode = "customer" | "business";

interface SessionState {
  ready: boolean;
  me: Me | null;
  mode: Mode;
  businessId: string | null;
  setMe: (me: Me | null) => void;
  setMode: (mode: Mode) => void;
  setBusiness: (id: string | null) => void;
  signedOut: () => void;
  hydrate: () => Promise<void>;
}

const PREFS = "plug.prefs";

/** Who is signed in, and whether the app is showing the customer side or the business side. */
export const useSession = create<SessionState>((set, get) => ({
  ready: false,
  me: null,
  mode: "customer",
  businessId: null,
  setMe: (me) => set({ me }),
  setMode: (mode) => {
    set({ mode });
    void AsyncStorage.setItem(PREFS, JSON.stringify({ mode, businessId: get().businessId }));
  },
  setBusiness: (businessId) => {
    set({ businessId });
    void AsyncStorage.setItem(PREFS, JSON.stringify({ mode: get().mode, businessId }));
  },
  signedOut: () => set({ me: null }),
  hydrate: async () => {
    const raw = await AsyncStorage.getItem(PREFS);
    if (raw) {
      const p = JSON.parse(raw) as { mode?: Mode; businessId?: string | null };
      set({ mode: p.mode ?? "customer", businessId: p.businessId ?? null });
    }
  },
}));
