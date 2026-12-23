import { expect, test } from "@playwright/test";

/** The site builder: change the template and the headline, see nothing change live until Publish, then see it live. */
test("a business owner edits their site and publishes it", async ({ page }) => {
  const headline = `Fresh fades in Digbeth ${Date.now().toString(36)}`;

  await page.goto("/dashboard/site");
  await page.getByTestId("login").fill("leon");
  await page.getByTestId("password").fill("plugdemo123");
  await page.getByTestId("submit-account").click();
  await expect(page.getByRole("heading", { name: "Your site" })).toBeVisible();

  await page.getByRole("button", { name: /^Editorial/ }).click();
  await expect(page.getByRole("button", { name: /^Editorial/ })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Header", exact: true }).click();
  await page.getByLabel("Headline", { exact: true }).fill(headline);
  await expect(page.getByText("Draft saved. Not live yet.")).toBeVisible({ timeout: 10_000 });

  // Saved, but not live yet.
  const live = await page.context().newPage();
  await live.goto("/sharplines");
  await expect(live.getByRole("heading", { name: headline })).toHaveCount(0);

  await page.getByTestId("publish").click();
  await expect(page.getByTestId("publish")).toHaveText("Published");

  await live.reload();
  await expect(live.getByRole("heading", { level: 1, name: headline })).toBeVisible();
});
