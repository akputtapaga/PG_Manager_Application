import { expect, test } from "@playwright/test";
import { ownerLogin, tenantLogin } from "./helpers";

test.describe("On a phone", () => {
  test("owner uses the bottom nav and bed sheet", async ({ page }) => {
    await ownerLogin(page);
    const nav = page.locator("nav").filter({ hasText: "More" });
    await expect(nav).toBeVisible();
    await nav.getByRole("link", { name: "Beds" }).click();
    await expect(page).toHaveURL(/\/app\/beds/);
    await page.locator('[data-state="vacant"]').first().click();
    await expect(page.getByRole("dialog").getByText("Vacant bed")).toBeVisible();
    await page.getByRole("button", { name: "Close" }).last().click();
    await nav.getByRole("button", { name: "More" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Complaints" }).click();
    await expect(page).toHaveURL(/\/app\/complaints/);
  });

  test("rent list shows cards with actions", async ({ page }) => {
    await ownerLogin(page);
    await page.goto("/app/rent?f=pending");
    await expect(page.getByRole("button", { name: "Mark paid" }).first()).toBeVisible();
  });

  test("tenant app fits the screen", async ({ page }) => {
    await tenantLogin(page);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  });
});
