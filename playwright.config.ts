import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.PORT ?? "3100";
const BASE = process.env.PW_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  fullyParallel: true,
  workers: process.env.CI ? 1 : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: BASE,
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  // Start the production server for the tests unless PW_BASE_URL points elsewhere.
  webServer: process.env.PW_BASE_URL
    ? undefined
    : {
        command: "npm run build && npm run start",
        url: BASE,
        timeout: 240_000,
        reuseExistingServer: !process.env.CI,
        env: { PORT, PM_ENABLE_HARNESS: "1" },
      },
});
