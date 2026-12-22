import { afterEach, describe, expect, it, vi } from "vitest";
import { locatePostcode } from "./geo";

describe("locatePostcode", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("rejects things that are not UK postcodes without calling out", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await locatePostcode("Lagos")).toBeNull();
    expect(await locatePostcode("")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns coordinates and the tidy postcode", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ result: { latitude: 52.49, longitude: -1.93, postcode: "B21 9RY" } }), { status: 200 })));
    expect(await locatePostcode(" b21 9ry ")).toEqual({ lat: 52.49, lng: -1.93, postcode: "B21 9RY" });
  });

  it("returns null when the postcode is unknown or the service is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    expect(await locatePostcode("ZZ1 1ZZ")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await locatePostcode("B21 9RY")).toBeNull();
  });
});
