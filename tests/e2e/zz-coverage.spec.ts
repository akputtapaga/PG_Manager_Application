import { expect, test, type Page } from "@playwright/test";
import { ownerLogin, sql, tenantLogin, toast } from "./helpers";

/**
 * Features the first suites did not cover. Runs last (file name) because it changes demo data:
 * it uses tenants the other suites do not touch (Meera Joshi, Nikhil Joshi, Divya Pillai).
 */

/** Clicks a WhatsApp button and returns the wa.me link it opens. */
async function waLinkFrom(page: Page, click: () => Promise<void>) {
  const popup = page.waitForEvent("popup");
  await click();
  const p = await popup;
  await p.waitForURL(/wa\.me|whatsapp/, { timeout: 10_000 }).catch(() => {});
  const url = decodeURIComponent(p.url()).replace(/\+/g, " ");
  await p.close();
  return url;
}

async function openTenant(page: Page, name: string) {
  await page.goto("/app/tenants");
  await page.getByRole("link", { name: new RegExp(name) }).first().click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

test.describe("Owner: WhatsApp messages", () => {
  test.beforeEach(async ({ page }) => ownerLogin(page));

  test("rent reminder opens WhatsApp with the amount and the pay link", async ({ page }) => {
    await page.goto("/app/rent?f=overdue");
    const url = await waLinkFrom(page, () => page.getByRole("button", { name: "Remind", exact: true }).first().click());
    expect(url).toMatch(/(wa\.me\/|phone=)91\d{10}/);
    expect(url).toMatch(/₹[\d,]+/);
    expect(url).toMatch(/\/pay\/[0-9a-f]{32}/);
  });

  test("receipt and app link go out on WhatsApp from the tenant profile", async ({ page }) => {
    await openTenant(page, "Meera Joshi");
    const receipt = await waLinkFrom(page, () => page.getByRole("button", { name: "Send", exact: true }).first().click());
    expect(receipt).toMatch(/(wa\.me\/|phone=)91\d{10}/);
    expect(receipt).toMatch(/RCP-\d+|\/receipt\//);
    const welcome = await waLinkFrom(page, () => page.getByRole("button", { name: "Send app link" }).click());
    expect(welcome).toMatch(/\/t\/login|\/t\b/);
  });
});

test.describe("Owner: rent and bills", () => {
  test.beforeEach(async ({ page }) => ownerLogin(page));

  test("add an extra charge to a bill", async ({ page }) => {
    await page.goto("/app/rent?f=overdue");
    await page.getByRole("button", { name: "Add charge" }).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("What for").fill("Laundry");
    await sheet.getByLabel("Amount (₹)").fill("250");
    await sheet.getByRole("button", { name: "Add to bill" }).click();
    await toast(page, /added|Laundry/i);
    const db = sql();
    const [row] = await db`select count(*)::int n from invoices where lines::text like '%Laundry%'`;
    await db.end();
    expect(row!.n).toBeGreaterThan(0);
  });

  test("reject a UPI payment the owner did not receive", async ({ page }) => {
    const db = sql();
    const [before] = await db`select count(*)::int n from payments where status = 'verifying'`;
    await page.goto("/app/rent");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Not received" }).first().click();
    await toast(page, "Marked as not received");
    const [after] = await db`select count(*)::int n from payments where status = 'verifying'`;
    await db.end();
    expect(after!.n).toBe(before!.n - 1);
  });

  test("create next month's bills by hand, then again finds nothing new", async ({ page }) => {
    const db = sql();
    const [{ next }] = await db`select to_char(date_trunc('month', max(period || '-01')::date) + interval '1 month', 'YYYY-MM') as next from invoices`;
    await page.goto(`/app/rent?m=${next}`);
    await page.getByRole("button", { name: /^Create .* bills$/ }).click();
    await toast(page, /\d+ bills created/);
    const [{ n }] = await db`select count(*)::int n from invoices where period = ${next}`;
    expect(n).toBeGreaterThan(20);
    await page.getByRole("button", { name: "Bill new tenants" }).click();
    await toast(page, "All bills for this month already exist");
    await db.end();
  });
});

test.describe("Owner: tenants", () => {
  test.beforeEach(async ({ page }) => ownerLogin(page));

  test("edit a tenant's details", async ({ page }) => {
    await openTenant(page, "Nikhil Joshi");
    await page.getByRole("button", { name: "Edit details" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Company / college").fill("Infosys, Electronic City");
    await sheet.getByLabel("Emergency name").fill("Suresh Joshi");
    await sheet.getByRole("button", { name: "Save" }).click();
    await toast(page, "Saved");
    await expect(page.getByText(/Infosys, Electronic City/)).toBeVisible();
    await expect(page.getByText(/Suresh Joshi/)).toBeVisible();
  });

  test("move a tenant to another bed", async ({ page }) => {
    await openTenant(page, "Nikhil Joshi");
    await page.getByRole("button", { name: "Change bed" }).click();
    const sheet = page.getByRole("dialog");
    const select = sheet.getByLabel("New bed");
    const options = await select.locator("option").allTextContents();
    const target = options.find((o) => o.trim() && !/choose|select/i.test(o))!;
    await select.selectOption({ label: target });
    await sheet.getByRole("button", { name: "Move" }).click();
    await toast(page, /Moved to /);
  });

  test("reset a tenant's app PIN; the tenant signs in with it", async ({ page, browser }) => {
    await openTenant(page, "Divya Pillai");
    await page.getByRole("button", { name: "Reset app PIN" }).click();
    const shown = page.getByText(/New PIN: \d{4}/);
    await expect(shown).toBeVisible();
    const pin = (await shown.textContent())!.match(/\d{4}/)![0];
    const db = sql();
    const [t] = await db`select phone from tenants where name = 'Divya Pillai'`;
    await db.end();
    const tp = await (await browser.newContext()).newPage();
    await tenantLogin(tp, t!.phone, pin);
    await expect(tp.getByText(/Divya/).first()).toBeVisible();
  });

  test("create an online check-in link for a vacant bed", async ({ page }) => {
    await page.goto("/app/tenants/new");
    const box = page.locator("div", { hasText: "Create check-in link" }).last();
    const phone = box.getByLabel(/WhatsApp/).first();
    if (await phone.count()) await phone.fill("9000022222");
    await page.getByRole("button", { name: "Create check-in link" }).click();
    const link = page.getByTestId("invite-link");
    await expect(link).toContainText("/join/");
    const href = (await link.textContent())!.trim();
    await page.goto(href.replace(/^https?:\/\/[^/]+/, ""));
    await expect(page.getByLabel("Full name")).toBeVisible();
  });
});

test.describe("Owner: other screens", () => {
  test.beforeEach(async ({ page }) => ownerLogin(page));

  test("delete an expense", async ({ page }) => {
    await page.goto("/app/expenses");
    const rows = page.getByRole("button", { name: "Delete" });
    const before = await rows.count();
    expect(before).toBeGreaterThan(0);
    page.once("dialog", (d) => d.accept());
    await rows.first().click();
    await toast(page, /deleted|removed/i);
    await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(before - 1);
  });

  test("move an enquiry through its stages", async ({ page }) => {
    await page.goto("/app/leads");
    await page.getByRole("button", { name: "Contacted" }).first().click();
    await toast(page, /Contacted|Updated|Saved/i);
    await page.getByRole("button", { name: "Lost" }).first().click();
    await toast(page, /Lost|Updated|Saved/i);
  });

  test("edit a room and add a new room", async ({ page }) => {
    await page.goto("/app/settings/properties");
    await page.getByRole("button", { name: "Edit Room 104" }).click();
    let sheet = page.getByRole("dialog");
    await sheet.getByLabel("Rent per bed (₹)").fill("8200");
    await sheet.getByRole("button", { name: /Save/ }).click();
    await toast(page, /Saved|updated/i);
    await page.getByRole("button", { name: "+ Add room" }).first().click();
    sheet = page.getByRole("dialog");
    await sheet.getByLabel("Room number").fill("401");
    await sheet.getByLabel(/^Beds$/).fill("2");
    await sheet.getByLabel("Rent per bed (₹)").fill("7500");
    await sheet.getByRole("button", { name: /Add|Save/ }).last().click();
    await toast(page, /Room 401|added/i);
    await page.goto("/app/beds");
    await expect(page.getByText("401").first()).toBeVisible();
  });

  test("edit the public listing; the public page shows it", async ({ page }) => {
    await page.goto("/app/settings/properties");
    await page.getByRole("button", { name: "Edit listing" }).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel(/Amenities/).fill("WiFi, AC, Laundry, Gym");
    await sheet.getByRole("button", { name: /Save/ }).click();
    await toast(page, /Saved|updated/i);
    await page.goto("/p/sai-comfort-koramangala");
    await expect(page.getByText("Gym")).toBeVisible();
  });

  test("remove a manager", async ({ page }) => {
    await page.goto("/app/settings");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Remove" }).first().click();
    await toast(page, /can no longer sign in/);
  });

  test("dark mode is remembered after a reload", async ({ page }) => {
    await page.getByRole("button", { name: "Dark mode" }).first().click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("button", { name: "Light mode" }).first().click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
  });

  test("sign out ends the session", async ({ page }) => {
    await page.getByRole("button", { name: "Sign out" }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login/);
  });

  test("change the owner password, sign in with it, change it back", async ({ page }) => {
    const change = async (from: string, to: string) => {
      await page.goto("/app/settings");
      await page.getByLabel("Current password").fill(from);
      await page.getByLabel("New password").fill(to);
      await page.getByRole("button", { name: "Change password" }).click();
      await toast(page, /changed|Saved/i);
    };
    await change("demo1234", "newpass9876");
    await page.getByRole("button", { name: "Sign out" }).first().click();
    await ownerLogin(page, "demo@pgmanager.in", "newpass9876");
    await change("newpass9876", "demo1234");
  });
});

test.describe("Tenant app: more", () => {
  test("tenant sees receipts and the owner's notices, changes PIN, gives notice and signs out", async ({ page, browser }) => {
    // The owner posts a notice first.
    const op = await (await browser.newContext()).newPage();
    await ownerLogin(op);
    await op.goto("/app/complaints");
    await op.getByRole("button", { name: "Post notice" }).click();
    const sheet = op.getByRole("dialog");
    await sheet.getByLabel("Title").fill("Water tank cleaning on Sunday");
    await sheet.getByLabel("Message").fill("No water from 10 am to 1 pm.");
    await sheet.getByRole("button", { name: /Post/ }).last().click();
    await toast(op, /posted|Notice/i);
    // Owner resets Meera's PIN so the test knows it.
    await openTenant(op, "Meera Joshi");
    await op.getByRole("button", { name: "Reset app PIN" }).click();
    const pin = (await op.getByText(/New PIN: \d{4}/).textContent())!.match(/\d{4}/)![0];
    const db = sql();
    const [t] = await db`select phone from tenants where name = 'Meera Joshi'`;

    await tenantLogin(page, t!.phone, pin);
    await expect(page.getByText("Water tank cleaning on Sunday")).toBeVisible();
    await expect(page.getByRole("link", { name: /Receipt|RCP-/ }).first()).toBeVisible();

    await page.getByRole("button", { name: "Change PIN" }).click();
    await page.getByRole("dialog").getByLabel("New 4-digit PIN").fill("4321");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await toast(page, /PIN/);

    await page.getByRole("button", { name: "Give notice" }).click();
    await page.getByRole("dialog").getByRole("button").last().click();
    await toast(page, /notice|leaving/i);
    const [after] = await db`select status from tenants where name = 'Meera Joshi'`;
    await db.end();
    expect(after!.status).toBe("notice");

    await page.getByRole("button", { name: /Sign out|Log out/ }).first().click();
    await expect(page).toHaveURL(/\/t\/login/);
    await tenantLogin(page, t!.phone, "4321");
  });
});

test.describe("Installable app", () => {
  test("web app manifest and icon are served", async ({ request }) => {
    const m = await request.get("/manifest.webmanifest");
    expect(m.status()).toBe(200);
    const j = await m.json();
    expect(j.display).toBe("standalone");
    expect(j.icons.length).toBeGreaterThan(0);
    const icon = await request.get(j.icons[0].src);
    expect(icon.status()).toBe(200);
  });
});

test.describe("Add to Home screen", () => {
  test("the manifest lists PNG icons that load, and iPhone gets its own icon", async ({ request, page }) => {
    const m = await (await request.get("/manifest.webmanifest")).json();
    expect(m.display).toBe("standalone");
    const pngs = (m.icons as { src: string; sizes: string; type: string; purpose?: string }[]).filter((i) => i.type === "image/png");
    expect(pngs.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(pngs.some((i) => i.purpose === "maskable")).toBe(true);
    for (const i of pngs) {
      const r = await request.get(i.src);
      expect(r.status(), i.src).toBe(200);
      expect(r.headers()["content-type"]).toBe("image/png");
      expect((await r.body()).length).toBeGreaterThan(500);
    }
    expect((await request.get("/icons/nope.png")).status()).toBe(404);
    await page.goto("/t/login");
    const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
    const r = await request.get(apple!);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toBe("image/png");
  });
});
