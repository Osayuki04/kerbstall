import { describe, expect, it, vi } from "vitest";
import { createPlugClient, unwrap } from "./index";

/** A response that works like one but is not an instance of the global Response, as React Native's fetch returns. */
function foreignResponse(status: number, body: unknown) {
  const text = JSON.stringify(body);
  const res = {
    status,
    ok: status >= 200 && status < 300,
    statusText: "",
    headers: new Headers({ "content-type": "application/json", "content-length": String(text.length) }),
    body: {},
    bodyUsed: false,
    json: async () => JSON.parse(text),
    text: async () => text,
    clone: () => res,
  };
  return res;
}

describe("createPlugClient", () => {
  it("works with a fetch whose responses are not the global Response class", async () => {
    const seen: Request[] = [];
    const fetch = vi.fn(async (req: Request) => {
      seen.push(req);
      return foreignResponse(200, { id: "u1" }) as unknown as Response;
    });
    const api = createPlugClient({ baseUrl: "http://api.test", getToken: () => "tok", fetch: fetch as unknown as typeof globalThis.fetch });
    const me = await unwrap(api.GET("/v1/me"));
    expect(me).toEqual({ id: "u1" });
    expect(seen[0]?.headers.get("Authorization")).toBe("Bearer tok");
  });

  it("reports a 401 once and still returns the error", async () => {
    const onUnauthorized = vi.fn();
    const fetch = async () => foreignResponse(401, { title: "Sign in again", status: 401 }) as unknown as Response;
    const api = createPlugClient({ baseUrl: "http://api.test", onUnauthorized, fetch: fetch as unknown as typeof globalThis.fetch });
    await expect(unwrap(api.GET("/v1/me"))).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});
