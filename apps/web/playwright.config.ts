import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against a running stack: `docker compose up -d`, the API with the local profile (seeded),
 * and the web app. In CI the workflow starts both; locally set E2E_WEB_URL / E2E_API_URL if the ports differ.
 */
const web = process.env.E2E_WEB_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: web, trace: "retain-on-failure", ...devices["iPhone 13"], browserName: "chromium" },
  webServer: process.env.E2E_NO_SERVER
    ? undefined
    : { command: "pnpm start", url: web, reuseExistingServer: true, timeout: 120_000 },
});
