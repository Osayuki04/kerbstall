import { expect, test } from "@playwright/test";

// Runs at computer size, like the builder test, and on a different business so the two can run side by side.
test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

/**
 * A student starts from a ready-made site, adds links, a video and a contact form, publishes, and a visitor's
 * message lands in the owner's Messages tab.
 */
test("a starter site with links, a video and a contact form that reaches the owner", async ({ page, context }) => {
  const visitor = `Visitor ${Date.now().toString(36)}`;
  page.on("dialog", (d) => void d.accept());

  await page.goto("/dashboard/site");
  await page.getByTestId("login").fill("amara");
  await page.getByTestId("password").fill("plugdemo123");
  await page.getByTestId("submit-account").click();
  await expect(page.getByRole("heading", { name: "Your site" })).toBeVisible();
  const canvas = page.getByTestId("canvas");

  // A ready-made site for braiders, with its words.
  await page.getByRole("tab", { name: "Style" }).click();
  await page.getByRole("button", { name: /^Braids/ }).click();
  await expect(canvas.getByRole("textbox", { name: "Edit headline" })).toHaveText("Braids that last all term");

  // Links, like a link in bio.
  await page.getByRole("tab", { name: "Sections" }).click();
  await page.getByTestId("add-section").click();
  await page.getByTestId("add-links").click();
  await page.getByRole("button", { name: "Add a link" }).click();
  await page.getByLabel("Link 1 name").fill("Instagram");
  await page.getByLabel("Link 1 address").fill("instagram.com/ivyhair");
  await expect(canvas.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://instagram.com/ivyhair");

  // A video, which only saves once the link is one the site can play.
  await page.getByRole("button", { name: "All sections" }).click();
  await page.getByTestId("add-section").click();
  await page.getByTestId("add-video").click();
  await page.getByLabel("Video link").fill("https://youtu.be/dQw4w9WgXcQ");
  await expect(canvas.locator('iframe[src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"]')).toHaveCount(1);

  // A contact form.
  await page.getByRole("button", { name: "All sections" }).click();
  await page.getByTestId("add-section").click();
  await page.getByTestId("add-contact").click();
  await expect(canvas.getByRole("button", { name: "Send" })).toBeVisible();
  await page.getByLabel("Title", { exact: true }).fill(`Ask ${visitor}`);
  await expect(canvas.getByRole("region", { name: `Ask ${visitor}` })).toBeVisible();

  await expect(page.getByText("Draft saved. Not live yet.")).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("publish").click();
  await expect(page.getByTestId("publish")).toHaveText("Published");

  // A visitor sends a message from the live site.
  const live = await context.newPage();
  await live.goto("/ivyhair");
  await expect(live.getByRole("heading", { level: 1, name: "Braids that last all term" })).toBeVisible();
  await expect(live.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://instagram.com/ivyhair");
  await live.getByLabel("Name", { exact: true }).fill(visitor);
  await live.getByLabel("Email", { exact: true }).fill("visitor@example.com");
  await live.getByRole("textbox", { name: "Message" }).fill("Do you have anything this Saturday?");
  await live.getByRole("button", { name: "Send" }).click();
  await expect(live.getByText("Sent. They'll get back to you soon.")).toBeVisible();

  // It reaches the owner.
  await page.getByRole("tab", { name: /^Messages/ }).click();
  await page.getByRole("button", { name: new RegExp(visitor) }).click();
  await expect(page.getByText("Do you have anything this Saturday?").last()).toBeVisible();
  await expect(page.getByRole("link", { name: "Reply by email" })).toHaveAttribute("href", /^mailto:visitor@example\.com/);
});
