import { expect, test } from "@playwright/test";

/** Server on :3300 starts with an empty database and SETUP_CODE=482913, like a new client after new-client.sh. */
const B = "http://localhost:3300";

test.describe.serial("First-run setup for a new client", () => {
  test("an empty app sends the visitor to setup", async ({ page }) => {
    await page.goto(`${B}/login`);
    await expect(page).toHaveURL(/\/setup/);
  });

  test("a wrong setup code is refused, the right one creates the owner", async ({ page }) => {
    await page.goto(`${B}/setup`);
    await page.getByLabel("Setup code").fill("000000");
    await page.getByLabel("PG / business name").fill("Shanti Boys PG");
    await page.getByLabel("Your name").fill("Ramesh Gowda");
    await page.getByLabel("Mobile").fill("9845098450");
    await page.getByLabel("Email").fill("ramesh@shantipg.in");
    await page.getByLabel("Password").fill("shanti2027");
    await page.getByRole("button", { name: /Create|Start|Set up/ }).click();
    await expect(page.getByRole("status").filter({ hasText: /setup code is wrong/ }).first()).toBeVisible();
    await page.getByLabel("Setup code").fill("482913");
    await page.getByRole("button", { name: /Create|Start|Set up/ }).click();
    await expect(page).toHaveURL(/\/app\/settings\/properties\?welcome=1/);
    await expect(page.getByText(/Welcome! Start by adding your PG building/)).toBeVisible();
  });

  test("the owner adds the first building and gets rooms and beds", async ({ page }) => {
    await page.goto(`${B}/login`);
    await page.getByLabel("Email").fill("ramesh@shantipg.in");
    await page.getByLabel("Password").fill("shanti2027");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/app$/);
    await page.goto(`${B}/app/settings/properties`);
    await page.getByLabel("Property name").fill("Shanti Boys PG");
    await page.getByLabel("Area").fill("BTM Layout");
    await page.getByLabel("City").fill("Bengaluru");
    await page.getByLabel("Floors").fill("2");
    await page.getByLabel("Rooms per floor").fill("3");
    await page.getByLabel("Beds per room").fill("2");
    await page.getByRole("button", { name: /Add|Create/ }).last().click();
    await expect(page.getByRole("status").filter({ hasText: "Shanti Boys PG created with 6 rooms" }).first()).toBeVisible();
    await page.goto(`${B}/app/beds`);
    await expect(page.locator('[data-state="vacant"]')).toHaveCount(12);
  });

  test("setup is closed once the owner exists", async ({ page }) => {
    await page.goto(`${B}/setup`);
    await expect(page).toHaveURL(/\/login/);
  });
});
