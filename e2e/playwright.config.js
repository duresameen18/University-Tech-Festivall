import { defineConfig, devices } from "@playwright/test";
import { E2E } from "./e2e.env.js";

/**
 * Runs the real API (against a dedicated *_e2e Atlas database, reset by
 * global-setup.js) and the real client, then drives them in Chromium.
 */
export default defineConfig({
  testDir: "./tests",
  timeout: 10 * 60_000,
  expect: { timeout: 15_000 },
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  globalSetup: "./global-setup.js",
  use: {
    baseURL: E2E.clientUrl,
    viewport: { width: 1280, height: 720 },
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: [
    {
      command: "node server.js",
      cwd: "../server",
      url: `${E2E.apiUrl}/health`,
      env: {
        MONGODB_URI: E2E.mongoUri,
        PORT: String(E2E.apiPort),
        CLIENT_URL: E2E.clientUrl,
        DEMO_LOGIN: "true",
        ADMIN_EMAIL: E2E.accounts.admin,
        ORGANIZER1_EMAIL: E2E.accounts.organizer1,
        ORGANIZER2_EMAIL: E2E.accounts.organizer2,
        PARTICIPANT_EMAIL: E2E.accounts.participant,
      },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npx vite --port ${E2E.clientPort} --strictPort`,
      cwd: "../client",
      url: E2E.clientUrl,
      env: { VITE_API_URL: `${E2E.apiUrl}` },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
