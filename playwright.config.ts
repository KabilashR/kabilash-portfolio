import { defineConfig, devices } from "@playwright/test";

const PORT = 4100;

/**
 * End-to-end tests run against the production build served by the real API
 * (same CSP, compression and routing as production). Run `npm run test:e2e`.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npx tsx server/src/server.ts",
    url: `http://localhost:${PORT}/api/health/live`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      NODE_ENV: "production",
      PORT: String(PORT),
      STATIC_DIR: "client/dist",
      LOG_LEVEL: "warn",
      RATE_LIMIT_CONTACT_MAX: "500",
    },
  },
});
