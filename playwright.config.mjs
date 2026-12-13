import { defineConfig } from "@playwright/test";

const baseURL = process.env.LOCALKIT_TEST_URL || "http://localhost:3288";
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    channel: process.env.LOCALKIT_BROWSER || "chrome",
    viewport: { width: 1440, height: 960 },
  },
  webServer: process.env.LOCALKIT_TEST_URL ? undefined : {
    command: "pnpm dev --port 3288",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
