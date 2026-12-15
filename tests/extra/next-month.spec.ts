import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { EXTRA_DB } from "./global-setup";

/** Server on :3200 thinks today is 20 Jan 2027. */
const B = "http://localhost:3200";
const sql = () => postgres(EXTRA_DB, { onnotice: () => {} });

async function ownerLogin(page: import("@playwright/test").Page) {
  await page.goto(`${B}/login`);
  await page.getByLabel("Email").fill("demo@pgmanager.in");
  await page.getByLabel("Password").fill("demo1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/app$/);
}

test.describe.serial("Daily job on a new month", () => {
  test("creates January bills and adds late fees", async ({ request }) => {
    const res = await request.get(`${B}/api/cron`, { headers: { Authorization: "Bearer e2e-cron" } });
    expect(res.status()).toBe(200);
    const j = await res.json();
    expect(j.today).toBe("2027-01-20");
    const r = j.report[0];
    expect(r.billsCreated).toBeGreaterThan(20);
    expect(r.lateFeesUpdated).toBeGreaterThan(0);

    const db = sql();
    const [org] = await db`select late_fee_per_day, late_fee_grace_days, late_fee_cap, rent_due_day from orgs limit 1`;
    const jan = await db`select number, lines, total, due_date from invoices where period = '2027-01'`;
    expect(jan.length).toBe(r.billsCreated);
    // One unpaid January bill: its late fee follows the PG's rules exactly.
    const bill = jan.find((b) => String(b.due_date).length && (b.lines as { kind: string }[]).some((l) => l.kind === "late_fee"))!;
    const due = new Date(bill.due_date as string);
    const days = Math.round((Date.UTC(2027, 0, 20) - Date.UTC(due.getFullYear(), due.getMonth(), due.getDate())) / 86400000);
    const expected = Math.min(org!.late_fee_cap > 0 ? org!.late_fee_cap : Infinity, (days - org!.late_fee_grace_days) * org!.late_fee_per_day);
    expect((bill.lines as { kind: string; amount: number }[]).find((l) => l.kind === "late_fee")!.amount).toBe(expected);
    expect(bill.number).toMatch(/^INV-2701-\d{4}$/);

    await db.end();
  });

  test("running it again the same day creates nothing twice", async ({ request }) => {
    const j = await (await request.get(`${B}/api/cron`, { headers: { Authorization: "Bearer e2e-cron" } })).json();
    expect(j.report[0].billsCreated).toBe(0);
    expect(j.report[0].lateFeesUpdated).toBe(0);
  });

  test("Remind on an overdue January bill opens WhatsApp with the late-fee reminder typed in", async ({ page }) => {
    await ownerLogin(page);
    await page.context().route(/wa\.me|api\.whatsapp\.com/, (r) => r.fulfill({ body: "ok" }));
    await page.goto(`${B}/app/rent?f=overdue`);
    await expect(page.getByRole("button", { name: "Remind all pending" })).toHaveCount(0);
    const popup = page.waitForEvent("popup");
    await page.getByRole("button", { name: "Remind", exact: true }).first().click();
    const wa = await popup;
    await wa.waitForURL(/wa\.me/);
    const url = new URL(wa.url());
    expect(url.hostname).toBe("wa.me");
    expect(url.pathname).toMatch(/^\/91\d{10}$/);
    expect(url.searchParams.get("text")).toMatch(/Late fees apply from today.*\/pay\/[0-9a-f]{32}/);
  });

  test("a tenant joining mid-month gets a prorated first bill", async ({ page }) => {
    await ownerLogin(page);
    await page.goto(`${B}/app/tenants/new`);
    await page.getByLabel("Full name").fill("Mid Month Joiner");
    await page.getByLabel("Mobile (WhatsApp)").fill("9000033333");
    await expect(page.getByLabel("Move-in date").first()).toHaveValue("2027-01-20");
    await page.getByRole("button", { name: "Add tenant", exact: true }).last().click();
    await expect(page).toHaveURL(/\/app\/tenants\/[0-9a-f-]{36}/);
    const db = sql();
    const [inv] = await db`select i.lines, i.due_date from invoices i join tenants t on t.id = i.tenant_id where t.name = 'Mid Month Joiner' and i.period = '2027-01'`;
    await db.end();
    const rent = (inv!.lines as { kind: string; label: string }[]).find((l) => l.kind === "rent")!;
    expect(rent.label).toContain("12 of 31 days");
  });
});
