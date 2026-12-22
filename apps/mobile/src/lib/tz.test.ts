import { describe, expect, it } from "vitest";
import { addDays, at, clock, dayTitle, minutesOf, mondayOf, ymdOf } from "./tz";

describe("time zones", () => {
  it("puts a wall-clock time in London on the right instant in winter and summer", () => {
    expect(at("2026-12-22", 9 * 60 + 30, "Europe/London")).toBe("2026-12-22T09:30:00.000Z");
    expect(at("2026-07-01", 9 * 60 + 30, "Europe/London")).toBe("2026-07-01T08:30:00.000Z");
  });

  it("handles Lagos and Accra, which have no daylight saving", () => {
    expect(at("2026-07-01", 18 * 60, "Africa/Lagos")).toBe("2026-07-01T17:00:00.000Z");
    expect(at("2026-07-01", 18 * 60, "Africa/Accra")).toBe("2026-07-01T18:00:00.000Z");
  });

  it("survives the night the clocks go forward", () => {
    // 29 March 2026: 1am becomes 2am in London.
    expect(at("2026-03-29", 3 * 60, "Europe/London")).toBe("2026-03-29T02:00:00.000Z");
    expect(minutesOf("2026-03-29T02:00:00.000Z", "Europe/London")).toBe(3 * 60);
  });

  it("reads the date and minutes an instant falls on in the zone", () => {
    expect(ymdOf("2026-12-22T23:30:00.000Z", "Africa/Lagos")).toBe("2026-12-23");
    expect(minutesOf("2026-12-22T23:30:00.000Z", "Africa/Lagos")).toBe(30);
  });

  it("does calendar arithmetic across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(mondayOf("2026-12-27")).toBe("2026-12-21");
    expect(mondayOf("2026-12-21")).toBe("2026-12-21");
  });

  it("writes times and days the way the designs do", () => {
    expect(clock(0)).toBe("12am");
    expect(clock(9 * 60 + 30)).toBe("9:30am");
    expect(clock(12 * 60)).toBe("12pm");
    expect(clock(18 * 60 + 15)).toBe("6:15pm");
    expect(dayTitle("2026-12-11")).toBe("Fri 11 Dec");
  });
});
