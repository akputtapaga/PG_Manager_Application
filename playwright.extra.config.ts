import { defineConfig, devices } from "@playwright/test";

/**
 * Extra end-to-end checks that need special servers:
 *  - "Next month" server: the clock is set to 20 Jan 2027, to test the daily job (new bills, late fees).
 *  - "Fresh" server: an empty database, to test first-run setup with a setup code.
 *    TEST_ADMIN_URL=postgres://.../postgres EXTRA_DATABASE_URL=... FRESH_DATABASE_URL=... npx playwright test -c playwright.extra.config.ts
 */
const EXTRA_DB = process.env.EXTRA_DATABASE_URL || "postgres://postgres@localhost:5432/pgmanager_extra";
const FRESH_DB = process.env.FRESH_DATABASE_URL || "postgres://postgres@localhost:5432/pgmanager_fresh";
const common = { SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-0123456789", CRON_SECRET: "e2e-cron", INSECURE_COOKIES: "1", PGLITE_DIR: "" };

export default defineConfig({
  testDir: "./tests/extra",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  globalSetup: "./tests/extra/global-setup.ts",
  use: { ...devices["Desktop Chrome"], trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: [
    {
      command: "npx next start -p 3200",
      url: "http://localhost:3200/login",
      reuseExistingServer: false,
      env: {
        ...common,
        DATABASE_URL: EXTRA_DB,
        APP_URL: "http://localhost:3200",
        FAKE_TODAY: "2027-01-20",
      },
    },
    {
      command: "npx next start -p 3300",
      url: "http://localhost:3300/login",
      reuseExistingServer: false,
      env: { ...common, DATABASE_URL: FRESH_DB, APP_URL: "http://localhost:3300", SETUP_CODE: "482913" },
    },
  ],
});
