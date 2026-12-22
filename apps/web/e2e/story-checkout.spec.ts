import { expect, test } from "@playwright/test";

/**
 * Story link → guest checkout with phone OTP → paid order.
 * Uses the seeded home cook (mamats), whose live menu is renewed every time the API starts.
 * The owner makes a story link through the API, exactly as the app's Share to story screen does.
 */
const API = process.env.E2E_API_URL ?? "http://localhost:8080";
const OWNER = "+447700900103";

async function token(request: import("@playwright/test").APIRequestContext, phone: string) {
  const res = await request.post(`${API}/v1/dev/auth/verify`, { data: { phone, code: "000000" } });
  expect(res.ok()).toBeTruthy();
  return ((await res.json()) as { access_token: string }).access_token;
}

test("a guest opens a story link, signs in with a code and pays for a plate", async ({ page, request }) => {
  const owner = await token(request, OWNER);
  const auth = { Authorization: `Bearer ${owner}` };
  const mine = (await (await request.get(`${API}/v1/business/mine`, { headers: auth })).json()) as { business: { id: string } }[];
  const businessId = mine[0]!.business.id;
  const drops = (await (await request.get(`${API}/v1/businesses/${businessId}/drops`)).json()) as { id: string; takingOrders: boolean }[];
  const drop = drops.find((d) => d.takingOrders)!;
  const story = (await (await request.get(`${API}/v1/business/${businessId}/drops/${drop.id}/story?template=menu&channel=instagram`, { headers: auth })).json()) as { code: string };

  // A new guest each run, so the name step always shows.
  const guest = `07700 9${String(Date.now()).slice(-5)}`;

  await page.goto(`/s/${story.code}`);
  await expect(page).toHaveURL(new RegExp(`/mamats/drops/${drop.id}\\?ref=${story.code}`));
  await expect(page.getByText(/you came from .* story/i)).toBeVisible();

  await page.getByTestId("add").first().click();
  await page.getByTestId("order-now").click();
  await page.getByTestId("checkout").click();

  await page.getByTestId("phone").fill(guest);
  await page.getByRole("button", { name: "Text me a code" }).click();
  await page.getByTestId("otp").fill("000000");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Full name").fill("Playwright Guest");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByTestId("pay").click();
  // Hosted sandbox checkout (Paystack/Flutterwave stand-in) or the inline Stripe stand-in.
  const hosted = page.getByTestId("test-pay");
  if (await hosted.isVisible().catch(() => false)) await hosted.click();

  await expect(page).toHaveURL(/\/orders\//);
  await expect(page.getByTestId("order-status")).toHaveText("Order placed", { timeout: 20_000 });

  const links = (await (await request.get(`${API}/v1/business/${businessId}/story-links`, { headers: auth })).json()) as { code: string; clicks: number; orders: number }[];
  const link = links.find((l) => l.code === story.code)!;
  expect(link.clicks).toBeGreaterThanOrEqual(1);
  expect(link.orders).toBeGreaterThanOrEqual(1);
});
