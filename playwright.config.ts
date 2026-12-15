import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run the production build against a separate test database.
 *   TEST_DATABASE_URL=postgres://... npm run test:e2e
 * The database is wiped and re-seeded with the demo PG before the run.
 */
const DB = process.env.TEST_DATABASE_URL || "postgres://postgres@localhost:5432/pgmanager_test";
const PORT = 3100;
const env = {
  DATABASE_URL: DB,
  SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-0123456789",
  APP_URL: `http://localhost:${PORT}`,
  CRON_SECRET: "e2e-cron",
  INSECURE_COOKIES: "1",
  PGLITE_DIR: "",
};

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env,
  },
});

export { env as e2eEnv };
