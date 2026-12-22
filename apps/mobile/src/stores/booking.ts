import { create } from "zustand";

/** The booking being put together across C11 → C12 → C13. */
interface Draft {
  businessId?: string;
  businessName?: string;
  businessSlug?: string;
  serviceId?: string;
  serviceName?: string;
  durationMin?: number;
  price?: number;
  currency?: string;
  photo?: string;
  addonIds: string[];
  staffId?: string;
  start?: string;
  timezone?: string;
  set: (patch: Partial<Omit<Draft, "set" | "reset">>) => void;
  reset: () => void;
}

export const useBookingDraft = create<Draft>((set) => ({
  addonIds: [],
  set: (patch) => set(patch),
  reset: () => set({ businessId: undefined, serviceId: undefined, staffId: undefined, start: undefined, addonIds: [] }),
}));
