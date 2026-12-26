import { expect, test } from "@playwright/test";

/** Someone new signs up on the web and sets up a business: what they sell, details, where they work, then the checks. */
const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://localhost:58025";

test("a new person creates an account and sets up a business on the web", async ({ page, request }) => {
  const id = Date.now().toString(36);
  const username = `setup${id}`;
  const email = `${username}@example.com`;

  await page.goto("/start");
  await page.getByTestId("start-setup").click();
  await page.getByTestId("name").fill("Setup Tester");
  await page.getByTestId("username").fill(username);
  await page.getByTestId("email").fill(email);
  await page.getByTestId("password").fill("a-long-pass-123");
  await page.getByTestId("submit-account").click();

  await page.getByTestId("type-service").click();
  await page.getByRole("button", { name: "Barber" }).click();
  await page.getByTestId("sell-continue").click();

  await page.getByTestId("biz-name").fill(`Setup Cuts ${id}`);
  await expect(page.getByText("Available", { exact: true })).toBeVisible();
  await page.getByTestId("biz-phone").fill(`07700 9${String(Date.now()).slice(-5)}`);
  await page.getByTestId("details-continue").click();

  await page.getByTestId("address-line1").fill("1 Bristol Road");
  await page.getByLabel("Town or city").fill("Birmingham");
  await page.getByTestId("postcode").fill("B29 6BD");
  await page.getByTestId("location-continue").click();

  await expect(page.getByTestId("check-email")).toBeVisible();
  await expect(page.getByTestId("submit-review")).toBeDisabled();

  // The email code goes through the outbox to Mailpit.
  let code: string | undefined;
  await expect
    .poll(async () => {
      const list = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
      if (!list.ok()) return undefined;
      for (const m of ((await list.json()) as { messages: { ID: string }[] }).messages) {
        const msg = (await (await request.get(`${MAILPIT}/api/v1/message/${m.ID}`)).json()) as { Text: string };
        code = /\b(\d{6})\b/.exec(msg.Text)?.[1];
        if (code) break;
      }
      return code;
    }, { timeout: 30_000 })
    .toBeTruthy();

  await page.getByTestId("email-code").fill(code!);
  await page.getByTestId("check-email").getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByTestId("check-email").getByText("Done")).toBeVisible();
});
