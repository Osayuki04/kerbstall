import { expect, test } from "@playwright/test";

/** Sign in, sign out, and reset a forgotten password through the email link (read from Mailpit locally and in CI). */
const API = process.env.E2E_API_URL ?? "http://localhost:8080";
const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://localhost:58025";

test("a business owner signs in to the dashboard with a username and password", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByTestId("login").fill("amara");
  await page.getByTestId("password").fill("not-the-password");
  await page.getByTestId("submit-account").click();
  await expect(page.getByText("That username or password is not right")).toBeVisible();
  await page.getByTestId("password").fill("plugdemo123");
  await page.getByTestId("submit-account").click();
  await expect(page.getByText("Ivy Hair Studio").first()).toBeVisible();
});

test("someone who forgot their password gets a link by email and sets a new one", async ({ page, request }) => {
  const username = `reset${Date.now().toString(36)}`;
  const email = `${username}@example.com`;
  const signUp = await request.post(`${API}/v1/auth/sign-up`, { data: { username, email, password: "first-password-1", name: "Reset Tester" } });
  expect(signUp.status()).toBe(201);

  await page.goto("/forgot-password");
  await page.getByTestId("email").fill(email);
  await page.getByTestId("send-reset").click();
  await expect(page.getByTestId("reset-sent")).toBeVisible();

  // The email goes through the outbox to Mailpit.
  let link: string | undefined;
  await expect
    .poll(async () => {
      const list = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
      if (!list.ok()) return undefined;
      const id = ((await list.json()) as { messages: { ID: string }[] }).messages[0]?.ID;
      if (!id) return undefined;
      const msg = (await (await request.get(`${MAILPIT}/api/v1/message/${id}`)).json()) as { Text: string };
      link = /https?:\/\/\S+\/reset-password\?token=[\w-]+/.exec(msg.Text)?.[0];
      return link;
    }, { timeout: 30_000 })
    .toBeTruthy();

  const url = new URL(link!);
  await page.goto(`${url.pathname}${url.search}`);
  await page.getByTestId("password").fill("second-password-2");
  await page.getByTestId("confirm").fill("second-password-2");
  await page.getByTestId("save-password").click();
  await expect(page.getByTestId("reset-done")).toBeVisible();

  expect((await request.post(`${API}/v1/auth/sign-in`, { data: { login: username, password: "first-password-1" } })).status()).toBe(401);
  expect((await request.post(`${API}/v1/auth/sign-in`, { data: { login: username, password: "second-password-2" } })).ok()).toBeTruthy();
});
