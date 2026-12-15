import { expect, test } from "@playwright/test";
import { ownerLogin, sql } from "./helpers";

test.describe("Safety fixes", () => {
  test("a removed manager loses export access and lands on login", async ({ page }) => {
    const db = sql();
    const [o] = await db`select org_id, password_hash from users where email='demo@pgmanager.in'`;
    await db`insert into users (id,org_id,name,email,password_hash,role) values ('gone',${o!.org_id},'Gone','gone@x.in',${o!.password_hash},'manager')`;
    await ownerLogin(page, "gone@x.in", "demo1234");
    expect((await page.request.get("/api/export?type=tenants")).status()).toBe(200);
    await db`delete from users where id='gone'`;
    expect((await page.request.get("/api/export?type=tenants")).status()).toBe(401);
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login$/);
    await db.end();
  });

  test("the database refuses a second tenant in an occupied bed", async () => {
    const db = sql();
    const insert = db`insert into tenants (id,org_id,bed_id,name,phone,rent,move_in_date,status)
      select 'dup',org_id,bed_id,'Dup','9000000000',1,move_in_date,'active' from tenants where status='active' and bed_id is not null limit 1`;
    await expect(insert).rejects.toThrow(/tenants_bed_occupied_idx/);
    await db.end();
  });

  test("move-out from two screens settles only once", async ({ browser }) => {
    const db = sql();
    const [t] = await db`select id from tenants where status='active' and deposit_paid > 0 and phone <> '9845012345' limit 1`;
    const pages = [];
    for (let i = 0; i < 2; i++) {
      const p = await (await browser.newContext()).newPage();
      await ownerLogin(p);
      await p.goto(`/app/tenants/${t!.id}`);
      await p.getByRole("button", { name: "Move out & settle" }).click();
      pages.push(p);
    }
    await Promise.all(pages.map((p) => p.getByRole("dialog").getByRole("button", { name: "Confirm move-out" }).click()));
    await expect.poll(async () => (await db`select status from tenants where id=${t!.id}`)[0]!.status).toBe("exited");
    await pages[0]!.waitForTimeout(2000);
    const [r] = await db`select count(*)::int n from payments where tenant_id=${t!.id} and kind='refund'`;
    expect(r!.n).toBeLessThanOrEqual(1);
    await db.end();
  });

  test("check-in with Aadhaar needs a masked copy confirmation", async ({ page }) => {
    await ownerLogin(page);
    const db = sql();
    const [o] = await db`select id from orgs limit 1`;
    await db`insert into invites (id,org_id,token,rent,expires_at) values ('inv-aad',${o!.id},'aadhaartoken',9000, now() + interval '1 day')`;
    await page.goto("/join/aadhaartoken");
    await page.getByLabel("Full name (as on ID)").fill("Test Person");
    await page.getByLabel("Mobile (WhatsApp)").fill("9000011111");
    await page.getByLabel("Company / college").fill("Acme");
    await page.getByLabel("Permanent home address").fill("12 Main Road, Mysuru");
    await page.getByLabel("Emergency contact").fill("Parent");
    await page.getByLabel("Their mobile").fill("9000022222");
    await page.getByRole("button", { name: /Next|Continue/ }).click();
    await expect(page.getByTestId("masked-id")).toHaveCount(0);
    await page.getByLabel("ID type").selectOption("Aadhaar");
    await expect(page.getByTestId("masked-id")).toBeVisible();
    await db.end();
  });
});
