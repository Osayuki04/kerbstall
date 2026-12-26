import { expect, test } from "@playwright/test";

// The builder needs room for its side panel and canvas, so this file runs at computer size.
test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

// A 1×1 PNG, enough to go through the photo upload.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/**
 * The site builder: type over the headline on the page, change the font, add a page, upload a photo and use it
 * behind a section, see nothing change live until Publish, then see both pages live.
 */
test("a business owner builds a two-page site and publishes it", async ({ page, context }) => {
  const headline = `Fresh fades in Digbeth ${Date.now().toString(36)}`;

  await page.goto("/dashboard/site");
  await page.getByTestId("login").fill("leon");
  await page.getByTestId("password").fill("plugdemo123");
  await page.getByTestId("submit-account").click();
  await expect(page.getByRole("heading", { name: "Your site" })).toBeVisible();

  const canvas = page.getByTestId("canvas");
  const saved = page.getByText("Draft saved. Not live yet.");

  // Type straight onto the page.
  const editHeadline = canvas.getByRole("textbox", { name: "Edit headline" });
  await editHeadline.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(headline);
  await editHeadline.blur();
  await expect(editHeadline).toHaveText(headline);
  await expect(page.getByLabel("Headline", { exact: true })).toHaveValue(headline);
  await expect(saved).toBeVisible({ timeout: 10_000 });

  // A new font for the whole site.
  await page.getByRole("tab", { name: "Style" }).click();
  const classic = page.getByRole("button", { name: /^Classic/ });
  await classic.click();
  await expect(classic).toHaveAttribute("aria-pressed", "true");
  await expect(canvas.locator(".site")).toHaveAttribute("data-font", "classic");

  // A photo of their own, used behind a section.
  await page.getByRole("tab", { name: "Photos" }).click();
  await page.locator(".dropzone input[type=file]").setInputFiles({ name: "shop.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText(/Uploaded for your site \([1-9]\d*\)/)).toBeVisible({ timeout: 15_000 });

  // The header is still selected from typing, so its settings are open: go back to the list.
  await page.getByRole("tab", { name: "Sections" }).click();
  await page.getByRole("button", { name: "All sections" }).click();
  await page.getByRole("list", { name: "Sections on this page" }).getByRole("button", { name: /^Reviews/ }).click();
  const style = page.getByRole("region", { name: "Style" });
  await style.getByRole("group", { name: "Background" }).getByRole("button", { name: "Photo" }).click();
  await style.getByRole("button", { name: "Use this photo" }).first().click();
  await expect(canvas.locator(".e-block[data-block] section.bs-bg-image")).toHaveCount(1);

  // A second page, which joins the menu.
  await page.getByRole("tab", { name: "Pages" }).click();
  await page.getByRole("button", { name: "Add a page" }).click();
  await page.getByRole("button", { name: /^About/ }).click();
  await expect(page.getByLabel("Page", { exact: true })).toHaveValue(/.+/);
  // The link under the save status points at the page being edited, e.g. /sharplines/about.
  const pageLink = page.getByRole("link", { name: /\/sharplines\/[a-z0-9-]+/ });
  const pagePath = new URL((await pageLink.getAttribute("href"))!, page.url()).pathname;
  await expect(saved).toBeVisible({ timeout: 10_000 });

  // On a phone the menu folds away but still reaches every page.
  await page.getByRole("button", { name: "Phone" }).click();
  await canvas.getByLabel("Menu").click();
  await expect(canvas.locator(".s-menu-panel").getByRole("link", { name: "Home" })).toBeVisible();
  await page.getByRole("button", { name: "Computer" }).click();

  // Saved, but not live yet.
  const live = await context.newPage();
  await live.goto("/sharplines");
  await expect(live.getByRole("heading", { name: headline })).toHaveCount(0);

  await page.getByTestId("publish").click();
  await expect(page.getByTestId("publish")).toHaveText("Published");

  await live.reload();
  await expect(live.getByRole("heading", { level: 1, name: headline })).toBeVisible();
  await live.getByRole("navigation", { name: "Pages" }).first().getByRole("link", { name: "About" }).click();
  await expect(live).toHaveURL(new RegExp(`${pagePath}$`));
  await expect(live.getByRole("heading", { level: 1, name: /^About/ })).toBeAttached();
});
