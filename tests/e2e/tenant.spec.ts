import { expect, test } from "@playwright/test";
import { ownerLogin, pngFile, sql, tenantLogin, toast } from "./helpers";

test.describe("Tenant side", () => {
  test("self check-in from an invite link, then owner approves", async ({ page, browser }) => {
    await ownerLogin(page);
    await page.goto("/app/tenants/new");
    await page.getByRole("button", { name: "Create check-in link" }).click();
    const link = (await page.getByTestId("invite-link").textContent())!.trim();
    expect(link).toMatch(/\/join\/\w+/);

    const ctx = await browser.newContext();
    const t = await ctx.newPage();
    await t.goto(new URL(link).pathname);
    await expect(t.getByText("You're checking in to")).toBeVisible();
    // Step 1
    await t.getByLabel("Full name (as on ID)").fill("Ishaan Malhotra");
    await t.getByLabel("Mobile (WhatsApp)").fill("9123456780");
    await t.getByLabel("Company / college").fill("Zerodha");
    await t.getByLabel("Permanent home address").fill("Sector 21, Chandigarh");
    await t.getByLabel("Emergency contact").fill("Rakesh Malhotra");
    await t.getByLabel("Their mobile").fill("9812345678");
    await t.getByRole("button", { name: "Continue" }).click();
    // Step 2
    await t.getByLabel("ID number").fill("XXXX XXXX 4321");
    await t.getByTestId("id-input").setInputFiles(pngFile("aadhaar.png"));
    await t.getByTestId("selfie-input").setInputFiles(pngFile("selfie.png"));
    await t.getByRole("button", { name: "Continue" }).click();
    // Step 3: sign
    const pad = t.getByTestId("signature");
    await pad.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const box = (await pad.boundingBox())!;
    await t.mouse.move(box.x + 30, box.y + 40);
    await t.mouse.down();
    for (let i = 0; i < 12; i++) await t.mouse.move(box.x + 40 + i * 18, box.y + 30 + (i % 2) * 40);
    await t.mouse.up();
    await t.getByTestId("agree").check();
    await t.getByRole("button", { name: "Continue" }).click();
    // Step 4
    await t.getByLabel("4-digit PIN").fill("4321");
    await t.getByLabel("Repeat PIN").fill("4321");
    await t.getByRole("button", { name: "Finish check-in" }).click();
    await expect(t).toHaveURL(/\/t\?welcome=1/);
    await expect(t.getByText(/Check-in done!/)).toBeVisible();

    // Reopening the link as the same tenant goes to their app; anyone else sees it has expired.
    const same = await ctx.newPage();
    await same.goto(new URL(link).pathname);
    await expect(same).toHaveURL(/\/t\?welcome=1/);
    const otherCtx = await browser.newContext();
    const other = await otherCtx.newPage();
    await other.goto(new URL(link).pathname);
    await expect(other.getByText("This link has expired")).toBeVisible();
    await otherCtx.close();

    // Owner sees and approves it; documents are viewable by the owner.
    await page.goto("/app");
    await expect(page.getByText("Ishaan Malhotra finished online check-in")).toBeVisible();
    await page.getByRole("link", { name: "Review" }).first().click();
    await expect(page.getByRole("img", { name: "Selfie" })).toBeVisible();
    const src = await page.getByRole("img", { name: "Selfie" }).getAttribute("src");
    expect((await page.request.get(src!)).status()).toBe(200);
    // ...but not by an anonymous visitor.
    const anon = await browser.newContext();
    expect((await anon.request.get(new URL(src!, page.url()).toString())).status()).toBe(403);
    await page.getByRole("button", { name: "Approve check-in" }).click();
    await toast(page, "Ishaan Malhotra checked in");
    await ctx.close();
    await anon.close();
  });

  test("tenant sees dues and reports a UPI payment; owner sees it to confirm", async ({ page, browser }) => {
    await tenantLogin(page);
    await expect(page.getByRole("heading", { name: "Room 101 · Bed A" })).toBeVisible();
    await expect(page.getByTestId("tenant-due")).toContainText("₹");
    await page.getByRole("link", { name: /Pay with UPI/ }).click();
    await expect(page).toHaveURL(/\/pay\/\w+/);
    await expect(page.getByRole("link", { name: /Pay with GPay/ })).toHaveAttribute("href", /^upi:\/\/pay\?pa=saicomfortpg%40okaxis/);
    await expect(page.getByLabel("UPI QR code")).toBeVisible();
    await page.getByRole("button", { name: /already paid/ }).click();
    await page.getByLabel("UPI reference (UTR)").fill("123");
    await page.getByRole("button", { name: "Send for confirmation" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "UTR" })).toBeVisible();
    await page.getByLabel("UPI reference (UTR)").fill("412345678901");
    await page.getByRole("button", { name: "Send for confirmation" }).click();
    await toast(page, /owner will confirm/);
    await page.reload();
    await expect(page.getByText(/We got your payment/)).toBeVisible();

    const owner = await browser.newPage();
    await ownerLogin(owner);
    await owner.goto("/app/rent");
    await expect(owner.getByText("ref 412345678901")).toBeVisible();
  });

  test("tenant raises a complaint with a photo; owner sees the photo", async ({ page, browser }) => {
    await tenantLogin(page);
    await page.getByRole("button", { name: "New" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("What's the issue?").selectOption("Wi-Fi");
    await sheet.getByLabel("Describe it").fill("Router on floor 1 keeps restarting every hour");
    await sheet.locator('input[type="file"]').setInputFiles(pngFile("router.png"));
    await sheet.getByRole("button", { name: "Send to owner" }).click();
    await toast(page, /Complaint sent/);
    await expect(page.getByText("Router on floor 1 keeps restarting every hour")).toBeVisible();

    const owner = await browser.newPage();
    await ownerLogin(owner);
    await owner.goto("/app/complaints");
    await expect(owner.getByText("Router on floor 1 keeps restarting every hour")).toBeVisible();
    await expect(owner.getByRole("img", { name: "Complaint photo" }).first()).toBeVisible();
  });

  test("skipping a meal changes the kitchen's plate count", async ({ page, browser }) => {
    const owner = await browser.newPage();
    await ownerLogin(owner);
    await owner.goto("/app/food");
    const before = Number((await owner.getByTestId("count-lunch").textContent())!.match(/\d+/)![0]);

    await tenantLogin(page);
    const tile = page.getByTestId("meal-Today-lunch");
    const eating = (await tile.getAttribute("aria-pressed")) === "true";
    await tile.click();
    await toast(page, eating ? /Skipping lunch/ : /Lunch is back on/);

    await owner.reload();
    const after = Number((await owner.getByTestId("count-lunch").textContent())!.match(/\d+/)![0]);
    expect(after).toBe(eating ? before - 1 : before + 1);
  });

  test("tenant can open their agreement but not someone else's", async ({ page }) => {
    await tenantLogin(page);
    await page.getByRole("link", { name: "Agreement" }).click();
    await expect(page.getByText("Paying guest agreement")).toBeVisible();
    await expect(page.getByText(/Rohan Sharma/).first()).toBeVisible();
    const db = sql();
    const [{ id }] = await db`select id from tenants where name = 'Priya Nair'`;
    await db.end();
    const res = await page.goto(`/agreement/${id}`);
    expect(res!.status()).toBe(404);
  });

  test("wrong PIN is rejected", async ({ page }) => {
    await page.goto("/t/login");
    await page.getByLabel("Mobile number").fill("9845012345");
    await page.getByLabel("4-digit PIN").fill("0000");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "PIN is wrong" })).toBeVisible();
  });
});
