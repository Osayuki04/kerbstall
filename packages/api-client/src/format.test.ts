import { describe, expect, it } from "vitest";
import { duration, initials, money, time, toE164 } from "./format";

describe("format", () => {
  it("drops pence on whole pounds", () => {
    expect(money(8500, "GBP")).toBe("£85");
    expect(money(1579, "GBP")).toBe("£15.79");
    expect(money(900000, "NGN")).toBe("₦9,000");
  });
  it("writes times the way the designs do", () => {
    expect(time("2026-11-04T13:30:00Z", "Europe/London")).toBe("1:30pm");
    expect(time("2026-11-04T11:00:00Z", "Europe/London")).toBe("11am");
  });
  it("writes durations", () => {
    expect(duration(300)).toBe("5 hrs");
    expect(duration(90)).toBe("1.5 hrs");
    expect(duration(45)).toBe("45 mins");
  });
  it("normalises phone numbers", () => {
    expect(toE164("07700 900123")).toBe("+447700900123");
    expect(toE164("0803 123 4567", "NG")).toBe("+2348031234567");
    expect(toE164("+44 7700 900123")).toBe("+447700900123");
    expect(toE164("123")).toBeNull();
  });
  it("makes initials", () => {
    expect(initials("Maya Johnson")).toBe("MJ");
    expect(initials(undefined)).toBe("?");
  });
});
