import { describe, expect, it } from "vitest";
import { ApiError, createPlugClient, formatMoney, unwrap } from "./index";

describe("formatMoney", () => {
  it("matches the API's labels", () => {
    expect(formatMoney(1250, "GBP")).toBe("£12.50");
    expect(formatMoney(38000, "GBP")).toBe("£380");
    expect(formatMoney(900000, "NGN")).toBe("₦9,000");
    expect(formatMoney(15000, "GHS")).toBe("GH₵150");
  });
});

describe("createPlugClient", () => {
  it("adds the token and an idempotency key on money routes, and surfaces problem details", async () => {
    const seen: Request[] = [];
    const fake: typeof fetch = async (input) => {
      const req = input as Request;
      seen.push(req);
      return new Response(JSON.stringify({ status: 409, code: "sold-out", detail: "Sold out" }), {
        status: 409,
        headers: { "Content-Type": "application/problem+json" },
      });
    };
    const client = createPlugClient({ baseUrl: "http://api.test", getToken: () => "tok", fetch: fake });
    await expect(unwrap(client.POST("/v1/orders", { body: {} as never }))).rejects.toMatchObject({ code: "sold-out", status: 409 });
    expect(seen[0]?.headers.get("Authorization")).toBe("Bearer tok");
    expect(seen[0]?.headers.get("Idempotency-Key")).toBeTruthy();
    expect(new ApiError({ status: 500 }).message).toContain("500");
  });
});
