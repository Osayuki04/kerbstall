/** A week of opening or working hours, one stretch a day. Weekday 1 is Monday, as the API has it. */

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const TIMES = Array.from({ length: 35 }, (_, i) => 6 * 60 + i * 30); // 6am to 11pm

export type Day = { open: boolean; start: number; end: number };
export type Shift = { weekday?: number; start?: string; end?: string };

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const mins = (s?: string) => { const [h, m] = (s ?? "0:0").split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };

export const closedWeek = (): Day[] => DAYS.map(() => ({ open: false, start: 540, end: 1080 }));

/** Shifts from the API (weekday 1 = Monday) to one stretch a day. */
export function fromShifts(shifts: Shift[]): Day[] {
  return DAYS.map((_, i) => {
    const h = shifts.find((x) => x.weekday === i + 1);
    return h ? { open: true, start: mins(h.start), end: mins(h.end) } : { open: false, start: 540, end: 1080 };
  });
}

export function toRows(days: Day[]): { weekday: number; start: string; end: string }[] {
  return days.flatMap((d, i) => (d.open ? [{ weekday: i + 1, start: hhmm(d.start), end: hhmm(d.end) }] : []));
}

export const validWeek = (days: Day[]) => days.every((d) => !d.open || d.end > d.start);
