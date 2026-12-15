import { expect, test } from "@playwright/test";
import { ownerLogin, sql, toast } from "./helpers";

test.describe("Owner app", () => {
  test.beforeEach(async ({ page }) => ownerLogin(page));

  test("dashboard shows this month's collection and what needs attention", async ({ page }) => {
    await expect(page.getByText(/Rent collected in/)).toBeVisible();
    await expect(page.getByTestId("collected")).toContainText("₹");
    await expect(page.getByText("Needs your attention")).toBeVisible();
    await expect(page.getByText(/says they paid/).first()).toBeVisible();
    await expect(page.getByText("Kunal Bhatia finished online check-in")).toBeVisible();
  });

  test("approve a pending online check-in", async ({ page }) => {
    await page.getByRole("button", { name: "Approve" }).first().click();
    await toast(page, "Kunal Bhatia checked in");
    await expect(page.getByText("Kunal Bhatia finished online check-in")).toHaveCount(0);
  });

  test("bed map: record a payment on an overdue bed", async ({ page }) => {
    await page.goto("/app/beds");
    const overdue = page.locator('[data-state="overdue"]').first();
    await expect(overdue).toBeVisible();
    const testId = await overdue.getAttribute("data-testid");
    await overdue.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText("Balance due")).toBeVisible();
    await sheet.getByRole("button", { name: "Mark paid" }).click();
    await toast(page, /Payment of ₹[\d,]+ recorded · RCP-/);
    await page.reload();
    await expect(page.getByTestId(testId!)).not.toHaveAttribute("data-state", "overdue");
  });

  test("bed map filter shows only vacant beds", async ({ page }) => {
    await page.goto("/app/beds");
    await page.getByRole("button", { name: /Vacant/ }).click();
    const occupied = page.locator('[data-state="paid"]').first();
    await expect(occupied).toHaveClass(/opacity-25/);
  });

  test("confirm a UPI payment reported by a tenant", async ({ page }) => {
    await page.goto("/app/rent");
    const card = page.locator("div", { hasText: "UPI payments to confirm" }).last();
    await card.getByRole("button", { name: "Confirm" }).first().click();
    await toast(page, /Confirmed · RCP-\d+/);
  });

  test("rent filters and month navigation", async ({ page }) => {
    await page.goto("/app/rent?f=overdue");
    await expect(page.getByRole("link", { name: /Overdue/ })).toBeVisible();
    await page.getByRole("link", { name: "Previous month" }).click();
    await expect(page).toHaveURL(/m=\d{4}-\d{2}/);
    await expect(page.getByText("Billed")).toBeVisible();
  });

  test("waive a late fee", async ({ page }) => {
    await page.goto("/app/rent?f=overdue");
    page.once("dialog", (d) => d.accept());
    const waive = page.getByRole("button", { name: "Waive fee" }).first();
    await expect(waive).toBeVisible();
    await waive.click();
    await toast(page, "Late fee waived");
  });

  test("add a tenant by hand and get their app PIN", async ({ page }) => {
    await page.goto("/app/tenants/new");
    await page.getByLabel("Full name").fill("Test Tenant Kumar");
    await page.getByLabel("Mobile (WhatsApp)").fill("9000011111");
    await page.getByLabel("Deposit received now (₹)").fill("5000");
    await page.getByRole("button", { name: "Add tenant", exact: true }).last().click();
    await expect(page).toHaveURL(/\/app\/tenants\/[\w-]+\?pin=\d{4}/);
    await expect(page.getByRole("heading", { name: "Test Tenant Kumar" })).toBeVisible();
    await expect(page.getByText(/Tenant app PIN for Test/)).toBeVisible();
    // A bill for this month was created straight away.
    await expect(page.getByTestId("balance")).toContainText("₹");
    // The deposit was recorded.
    await expect(page.getByText("Deposit · UPI")).toBeVisible();
  });

  test("record notice, then move out with deposit settlement", async ({ page }) => {
    await page.goto("/app/tenants?tab=leaving");
    await page.getByRole("link", { name: /Harsh Patel/ }).click();
    await page.getByRole("button", { name: "Move out & settle" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Amount").first().fill("1500");
    await expect(sheet.getByText(/Refund to tenant|Tenant still owes/)).toBeVisible();
    await sheet.getByRole("button", { name: "Confirm move-out" }).click();
    await expect(page).toHaveURL(/\/app\/beds/);
    await page.goto("/app/tenants?tab=past");
    await expect(page.getByText("Harsh Patel")).toBeVisible();
  });

  test("give notice and withdraw it", async ({ page }) => {
    await page.goto("/app/tenants");
    await page.getByRole("link", { name: /Karthik Reddy/ }).click();
    await page.getByRole("button", { name: "Record notice" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Save notice" }).click();
    await toast(page, /Notice recorded/);
    await page.getByRole("button", { name: "Withdraw notice" }).click();
    await toast(page, "Notice withdrawn");
  });

  test("electricity readings are saved and added to bills", async ({ page }) => {
    await page.goto("/app/electricity");
    const cur = page.getByLabel("Room 101 current reading");
    const prev = Number(await page.getByLabel("Room 101 previous reading").inputValue());
    await cur.fill(String(prev + 150));
    await expect(page.getByText("₹1,500").first()).toBeVisible();
    await page.getByRole("button", { name: "Save & add to bills" }).click();
    await toast(page, /readings saved/);
  });

  test("weekly menu saves", async ({ page }) => {
    await page.goto("/app/food");
    await page.getByLabel("Monday breakfast").fill("Aloo paratha, curd, chai");
    await page.getByRole("button", { name: "Save menu" }).click();
    await toast(page, "Menu saved");
    await page.reload();
    await expect(page.getByLabel("Monday breakfast")).toHaveValue("Aloo paratha, curd, chai");
  });

  test("add an expense", async ({ page }) => {
    await page.goto("/app/expenses");
    await page.getByRole("button", { name: "Add expense" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Amount (₹)").fill("2350");
    await sheet.getByLabel("Note").fill("Gas cylinder refill");
    await sheet.getByRole("button", { name: "Save" }).click();
    await toast(page, "Expense added");
    await expect(page.getByText("Gas cylinder refill")).toBeVisible();
  });

  test("resolve a complaint and post a notice", async ({ page }) => {
    await page.goto("/app/complaints");
    await page.getByRole("button", { name: "Resolved" }).first().click();
    await toast(page, "Marked resolved");
    await page.getByRole("button", { name: "Post notice" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Title").fill("Pest control on Tuesday");
    await sheet.getByLabel("Message").fill("Please keep food items covered.");
    await sheet.getByRole("button", { name: "Post to tenant app" }).click();
    await toast(page, "Posted to the tenant app");
  });

  test("settings save and a new property gets rooms and beds", async ({ page }) => {
    await page.goto("/app/settings");
    await page.getByLabel("Late fee / day (₹)").fill("60");
    await page.getByRole("button", { name: "Save settings" }).click();
    await toast(page, "Settings saved");
    await page.goto("/app/settings/properties");
    await page.getByRole("button", { name: "Add property" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Property name").fill("Sai Comfort Annexe");
    await sheet.getByLabel("Floors").fill("2");
    await sheet.getByLabel("Rooms per floor").fill("2");
    await sheet.getByRole("button", { name: "Create property" }).click();
    await toast(page, "Sai Comfort Annexe created with 4 rooms");
    await page.goto("/app/beds");
    await page.getByRole("link", { name: "Sai Comfort Annexe" }).click();
    await expect(page.locator('[data-state="vacant"]')).toHaveCount(8);
  });

  test("reports and CSV exports", async ({ page }) => {
    await page.goto("/app/reports");
    await expect(page.getByText(/Profit in/)).toBeVisible();
    const res = await page.request.get("/api/export?type=tenants");
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain("Name,Phone,Email,Room");
    expect(body).toContain("Rohan Sharma");
  });

  test("enquiry from the public listing reaches the owner", async ({ page, browser }) => {
    const visitor = await browser.newPage();
    await visitor.goto("/p/sai-comfort-koramangala");
    await expect(visitor.getByRole("heading", { name: "Sai Comfort Boys PG" })).toBeVisible();
    await visitor.getByLabel("Your name").fill("Vivek Shetty");
    await visitor.getByLabel("Mobile number").fill("9988776655");
    await visitor.getByRole("button", { name: "Request a call back" }).click();
    await expect(visitor.getByText(/We.ll call you shortly/)).toBeVisible();
    await page.goto("/app/leads");
    await expect(page.getByText("Vivek Shetty")).toBeVisible();
  });

  test("bills and receipts open as public pages", async ({ page }) => {
    const db = sql();
    const [{ public_token }] = await db`select public_token from payments where status = 'confirmed' and kind = 'rent' limit 1`;
    await db.end();
    await page.goto(`/receipt/${public_token}`);
    await expect(page.getByText("Received with thanks")).toBeVisible();
  });
});

test("import tenants from a CSV", async ({ page }) => {
  await ownerLogin(page);
  await page.goto("/app/settings/import");
  const csv = [
    "Name,Mobile,Property,Room,Bed,Rent,Deposit paid,Move-in date",
    "Imran Qureshi,9876012345,Sai Comfort Boys PG,401,A,8500,17000,01/11/2026",
    "Bad Row,123,Sai Comfort Boys PG,401,B,8500,0,01/11/2026",
  ].join("\n");
  await page.getByTestId("import-file").setInputFiles({ name: "t.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Import tenants" }).click();
  await toast(page, "1 tenant imported, 1 row skipped");
  await expect(page.getByText(/Row 3: name or 10-digit mobile missing/)).toBeVisible();
  await page.goto("/app/tenants?q=Imran");
  await expect(page.getByText("Imran Qureshi")).toBeVisible();
  await expect(page.getByText(/401-A/)).toBeVisible();
});

test("owner adds a manager, resets their password, and the manager can sign in", async ({ page, browser }) => {
  await ownerLogin(page);
  await page.goto("/app/settings");
  const team = page.locator("form", { hasText: "Add manager" });
  await team.getByLabel("Name").fill("Ravi Warden");
  await team.getByLabel("Email").fill("ravi@pg.test");
  await team.getByLabel("Password").fill("ravi-pass-123");
  await team.getByRole("button", { name: "Add manager" }).click();
  await toast(page, "Ravi Warden can now sign in as manager");
  const row = page.locator("li", { hasText: "ravi@pg.test" });
  await row.getByRole("button", { name: "Reset password" }).click();
  const shown = await row.getByText(/New password: /).textContent();
  const newPass = shown!.replace("New password: ", "").trim();
  expect(newPass.length).toBeGreaterThanOrEqual(8);
  const m = await browser.newPage();
  await ownerLogin(m, "ravi@pg.test", newPass);
  await expect(m.getByText("Rent collected in", { exact: false })).toBeVisible();
});
