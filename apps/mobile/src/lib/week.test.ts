import { describe, expect, it } from "vitest";
import { closedWeek, fromShifts, toRows, validWeek } from "./week";

describe("week of hours", () => {
  it("round-trips the API's shifts", () => {
    const shifts = [
      { weekday: 1, start: "09:00:00", end: "17:30:00" },
      { weekday: 6, start: "10:00", end: "16:00" },
    ];
    const days = fromShifts(shifts);
    expect(days[0]).toEqual({ open: true, start: 540, end: 1050 });
    expect(days[1]?.open).toBe(false);
    expect(toRows(days)).toEqual([
      { weekday: 1, start: "09:00", end: "17:30" },
      { weekday: 6, start: "10:00", end: "16:00" },
    ]);
  });

  it("sends nothing for a closed week", () => {
    expect(toRows(closedWeek())).toEqual([]);
  });

  it("rejects a day that ends before it starts, but ignores closed days", () => {
    const days = closedWeek();
    days[2] = { open: true, start: 600, end: 540 };
    expect(validWeek(days)).toBe(false);
    days[2] = { open: false, start: 600, end: 540 };
    expect(validWeek(days)).toBe(true);
  });
});
