import { expect, test } from "@playwright/test";
import { ownerLogin, tenantLogin } from "./helpers";

test.describe("Access control", () => {
  test("signed-out visitors are sent to login", async ({ page }) => {
    await page.goto("/app/rent");
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/t");
    await expect(page).toHaveURL(/\/t\/login$/);
  });

  test("a tenant session cannot open the owner app", async ({ page }) => {
    await tenantLogin(page);
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("first-run setup is closed once an owner exists", async ({ page }) => {
    await page.goto("/setup");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("wrong owner password is rejected", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("demo@pgmanager.in");
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Email or password is wrong" })).toBeVisible();
  });

  test("APIs refuse anonymous callers", async ({ request }) => {
    expect((await request.get("/api/export?type=tenants")).status()).toBe(401);
    // A well-formed key is refused without a session; a malformed one is not even looked up.
    expect((await request.get("/api/files/some-org/kyc/0b6f4c1e-8f3a-4f7e-9d7c-2a1b3c4d5e6f.jpg")).status()).toBe(403);
    expect((await request.get("/api/files/some-org/kyc/x.jpg")).status()).toBe(404);
    expect((await request.get("/api/cron")).status()).toBe(401);
  });

  test("daily cron runs with the secret", async ({ request }) => {
    const res = await request.get("/api/cron", { headers: { Authorization: "Bearer e2e-cron" } });
    expect(res.status()).toBe(200);
    const j = await res.json();
    expect(j.ok).toBe(true);
    expect(j.report[0].org).toBe("Sai Comfort PG");
  });

  test("a manager can work but cannot change settings", async ({ page }) => {
    await ownerLogin(page, "manager@pgmanager.in", "demo1234");
    await page.goto("/app/settings");
    await expect(page.getByRole("button", { name: "Save settings" })).toHaveCount(0);
    await expect(page.getByLabel("Business name")).toBeDisabled();
    await page.goto("/app/rent");
    await expect(page.getByText("Billed")).toBeVisible();
  });

  test("repeated wrong passwords lock that login for a while", async ({ page }) => {
    await page.goto("/login");
    for (let i = 0; i < 8; i++) {
      await page.getByLabel("Email").fill("lockout@test.in");
      await page.getByLabel("Password").fill(`wrong-${i}`);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page.getByRole("alert").filter({ hasText: "Email or password is wrong" })).toBeVisible();
    }
    await page.getByLabel("Email").fill("lockout@test.in");
    await page.getByLabel("Password").fill("wrong-again");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Too many wrong tries" })).toBeVisible();
  });

  test("privacy and terms pages name the PG", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: "Privacy policy" })).toBeVisible();
    await expect(page.getByText(/run by Sai Comfort PG/)).toBeVisible();
    await page.goto("/terms");
    await expect(page.getByRole("heading", { name: "Terms of use" })).toBeVisible();
  });

  test("unknown pages show a 404", async ({ page }) => {
    const res = await page.goto("/pay/does-not-exist");
    expect(res!.status()).toBe(404);
    await expect(page.getByText("This page isn't here")).toBeVisible();
  });
});
