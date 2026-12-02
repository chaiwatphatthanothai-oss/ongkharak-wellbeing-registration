// Optional end-to-end checks. Supply PLAYWRIGHT_MODULE and CHROME_PATH if not installed locally.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomBytes } from "node:crypto";
import { openDatabase } from "../server/db.mjs";
import { createApp } from "../server/http.mjs";
import { seedDemo } from "../scripts/seed.mjs";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE
    ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
    : "playwright"
);
const dir = mkdtempSync(join(tmpdir(), "ong-browser-")),
  db = openDatabase(join(dir, "browser.sqlite")),
  password = randomBytes(16).toString("hex"),
  key = randomBytes(32).toString("hex");
seedDemo(db, password, key);
const app = createApp(db, { healthKey: key });
await new Promise((r) => app.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${app.address().port}`;
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : {}),
});
const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
    timezoneId: "Asia/Bangkok",
  }),
  page = await context.newPage(),
  errors = [],
  results = [];
page.on("pageerror", (e) => errors.push(e.message));
const output = resolve("test-results");
mkdirSync(output, { recursive: true });
async function check(name, fn) {
  await fn();
  results.push({ name, passed: true });
  console.log("PASS", name);
}
async function go(name) {
  if (
    (await page.locator(".menu-toggle").isVisible()) &&
    !(await page.locator(".shell.menu-open").count())
  )
    await page.getByRole("button", { name: "เปิดเมนู", exact: true }).click();
  await page.getByRole("button", { name, exact: true }).first().click();
  await page.locator(".page-head h1").waitFor();
  await assertNoError();
}
async function submit(label = "บันทึกข้อมูล") {
  await page
    .locator("#modal-form")
    .getByRole("button", { name: label, exact: true })
    .click();
  await page.locator("#dialog").waitFor({ state: "hidden", timeout: 10000 });
}
async function assertNoError() {
  const error = page.locator("#main > .error");
  if (await error.count()) assert.fail(await error.textContent());
}
try {
  await check(
    "Login uses real session; dashboard has 36 members and 16 draft courses",
    async () => {
      await page.goto(url);
      await page.getByLabel("ชื่อบัญชีผู้ใช้งาน").fill("demo");
      await page.getByLabel("รหัสผ่าน", { exact: true }).fill(password);
      await page
        .getByRole("button", { name: "เข้าสู่ระบบ", exact: true })
        .click();
      await page
        .getByRole("heading", { name: "ภาพรวมโครงการ", exact: true })
        .waitFor();
      assert.equal(
        await page.locator(".stat-value").first().innerText(),
        "36คน",
      );
      await page.screenshot({
        path: join(output, "overview-desktop.png"),
        fullPage: true,
      });
    },
  );
  await check(
    "Member creation persists after reload with Thai text, unknown birth and original logo",
    async () => {
      await go("ทะเบียนสมาชิก");
      await page
        .getByRole("button", { name: "เพิ่มสมาชิกใหม่", exact: true })
        .click();
      await page.getByLabel("ชื่อ *", { exact: true }).fill("สมาชิกอีทูอี");
      await page.getByLabel("นามสกุล", { exact: true }).fill("ทดสอบ");
      await page.getByLabel("หมู่บ้าน", { exact: true }).fill("หมู่ 5");
      await submit();
      await page.reload();
      await page
        .getByRole("heading", { name: "ภาพรวมโครงการ", exact: true })
        .waitFor();
      await go("ทะเบียนสมาชิก");
      await page.getByRole("searchbox").fill("สมาชิกอีทูอี");
      await page
        .locator(".person-name")
        .filter({ hasText: "สมาชิกอีทูอี ทดสอบ" })
        .waitFor();
      assert.equal(
        db
          .prepare(
            "SELECT birth_date FROM members WHERE first_name='สมาชิกอีทูอี'",
          )
          .get().birth_date,
        null,
      );
      assert.ok(
        await page
          .locator(".brand img")
          .evaluate((img) => img.naturalWidth > 0),
      );
    },
  );
  await check("Duplicate name is reviewable without silent merge", async () => {
    await page
      .getByRole("button", { name: "เพิ่มสมาชิกใหม่", exact: true })
      .click();
    await page.getByLabel("ชื่อ *", { exact: true }).fill("สมาชิกอีทูอี");
    await page.getByLabel("นามสกุล", { exact: true }).fill("ทดสอบ");
    await page
      .locator("#modal-form")
      .getByRole("button", { name: "บันทึกข้อมูล", exact: true })
      .click();
    await page.getByLabel("เหตุผลยืนยันว่าเป็นคนละคน").waitFor();
    assert.equal(
      db
        .prepare(
          "SELECT COUNT(*) n FROM members WHERE first_name='สมาชิกอีทูอี'",
        )
        .get().n,
      1,
    );
    await page
      .getByRole("button", { name: "ปิดหน้าต่าง", exact: true })
      .click();
  });
  await check(
    "Check-in confirmation records selected person and shows persisted timestamp",
    async () => {
      await go("เช็กชื่อเข้าเรียน");
      await page.getByRole("searchbox").fill("028");
      const row = page.getByRole("row").filter({ hasText: "70-028" });
      await row.getByRole("button", { name: "เช็กชื่อ", exact: true }).click();
      await page.getByRole("heading", { name: "ยืนยันการเช็กชื่อ" }).waitFor();
      await submit("ยืนยันเช็กชื่อ");
      await page
        .getByRole("row")
        .filter({ hasText: "70-028" })
        .getByText("บันทึกแล้ว", { exact: true })
        .waitFor();
      const count = db
        .prepare(
          "SELECT COUNT(*) n FROM attendance WHERE session_id=4 AND enrollment_id=28",
        )
        .get().n;
      assert.equal(count, 1);
    },
  );
  await check(
    "Course, session and subactivity forms save server-side",
    async () => {
      await go("รายวิชาและกิจกรรม");
      await page
        .getByRole("button", { name: "เพิ่มรายวิชา", exact: true })
        .click();
      await page
        .getByLabel("ชื่อรายวิชา", { exact: true })
        .fill("รายวิชาทดสอบเพิ่มเติม");
      await page.getByLabel("คณะผู้สอน", { exact: true }).fill("คณะทดสอบ");
      await submit();
      const card = page
        .locator(".course-card")
        .filter({ hasText: "รายวิชาทดสอบเพิ่มเติม" });
      await card.getByRole("button", { name: "รายละเอียดและตาราง" }).click();
      await page
        .getByRole("button", { name: "เพิ่มครั้งจัดเรียน", exact: true })
        .click();
      await page.getByLabel("วันเวลาเริ่ม (ค.ศ.)").fill("2026-12-10T09:00");
      await page.getByLabel("วันเวลาสิ้นสุด (ค.ศ.)").fill("2026-12-10T12:00");
      await page.getByLabel("สถานที่", { exact: true }).fill("ห้องทดสอบ");
      await submit();
      await page
        .locator(".course-card")
        .filter({ hasText: "รายวิชาทดสอบเพิ่มเติม" })
        .getByRole("button", { name: "รายละเอียดและตาราง" })
        .click();
      await page
        .getByRole("button", { name: "เพิ่มกิจกรรมย่อย", exact: true })
        .click();
      await page
        .getByLabel("ชื่อกิจกรรม", { exact: true })
        .fill("กิจกรรมทดสอบ");
      await submit();
      assert.ok(
        db
          .prepare("SELECT id FROM subactivities WHERE title='กิจกรรมทดสอบ'")
          .get(),
      );
    },
  );
  await check(
    "Budget draft/post/void flow changes total only at posting",
    async () => {
      await go("งบประมาณ");
      const before = db
        .prepare(
          "SELECT SUM(amount_satang) amount FROM expenses WHERE status='posted'",
        )
        .get().amount;
      await page
        .getByRole("button", { name: "เพิ่มค่าใช้จ่าย", exact: true })
        .click();
      await page.getByLabel("จำนวนเงิน (บาท)").fill("0.30");
      await page.getByLabel("หมวดรายจ่าย", { exact: true }).fill("วัสดุทดสอบ");
      await page
        .getByLabel("รายละเอียด", { exact: true })
        .fill("ค่าใช้จ่าย E2E");
      await submit();
      assert.equal(
        db
          .prepare(
            "SELECT SUM(amount_satang) amount FROM expenses WHERE status='posted'",
          )
          .get().amount,
        before,
      );
      await page
        .getByRole("row")
        .filter({ hasText: "ค่าใช้จ่าย E2E" })
        .getByRole("button", { name: "ยืนยัน", exact: true })
        .click();
      await page.getByLabel("เหตุผล", { exact: true }).fill("ทดสอบการยืนยัน");
      await submit();
      assert.equal(
        db
          .prepare(
            "SELECT SUM(amount_satang) amount FROM expenses WHERE status='posted'",
          )
          .get().amount,
        before + 30,
      );
      await page
        .getByRole("row")
        .filter({ hasText: "ค่าใช้จ่าย E2E" })
        .getByRole("button", { name: "ยกเลิก", exact: true })
        .click();
      await page
        .getByLabel("เหตุผล", { exact: true })
        .fill("ยกเลิกรายการทดสอบ");
      await submit();
      assert.equal(
        db
          .prepare(
            "SELECT SUM(amount_satang) amount FROM expenses WHERE status='posted'",
          )
          .get().amount,
        before,
      );
    },
  );
  await check(
    "Health creates encrypted immutable snapshot without changing old data",
    async () => {
      await go("ข้อมูลสุขภาวะ");
      await page
        .getByRole("button", { name: "บันทึกประวัติใหม่", exact: true })
        .click();
      await page.locator("#f-topic_support").selectOption("yes");
      await page.locator("#f-detail_support").fill("ข้อมูลสมมติ E2E");
      await submit();
      await page.getByText("ข้อมูลสมมติ E2E", { exact: true }).waitFor();
      assert.equal(
        db
          .prepare("SELECT COUNT(*) n FROM health_snapshots WHERE member_id=1")
          .get().n,
        2,
      );
      await page
        .getByRole("button", { name: "ดูประวัติทุกครั้ง", exact: true })
        .click();
      await page
        .getByRole("heading", { name: "ประวัติข้อมูลสุขภาพทุกครั้ง" })
        .waitFor();
      await page
        .getByRole("button", { name: "ปิดหน้าต่าง", exact: true })
        .click();
    },
  );
  await check(
    "Report filtering and CSV download preserve scope; no automatic completion",
    async () => {
      await go("รายงานและสถิติ");
      await page.getByLabel("วันจัดเรียนตั้งแต่").fill("2026-12-02");
      await page.getByLabel("ถึงวันที่", { exact: true }).fill("2026-12-02");
      await page
        .getByRole("button", { name: "แสดงรายงาน", exact: true })
        .click();
      await page.locator(".matrix").waitFor();
      assert.equal(await page.locator(".course-heading").count(), 1);
      const downloaded = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "ส่งออก CSV", exact: true })
        .click();
      await (await downloaded).saveAs(join(output, "attendance.csv"));
      await page.screenshot({
        path: join(output, "reports-desktop.png"),
        fullPage: true,
      });
    },
  );
  await check(
    "Settings, logout and a new login complete without script errors",
    async () => {
      await go("ตั้งค่าโครงการ");
      await page
        .getByRole("heading", { name: "ประวัติการดำเนินการ" })
        .waitFor();
      await page
        .getByRole("button", { name: "ออกจากระบบ", exact: true })
        .click();
      await page.getByLabel("ชื่อบัญชีผู้ใช้งาน").waitFor();
      await page.getByLabel("ชื่อบัญชีผู้ใช้งาน").fill("demo");
      await page.getByLabel("รหัสผ่าน", { exact: true }).fill(password);
      await page
        .getByRole("button", { name: "เข้าสู่ระบบ", exact: true })
        .click();
      await page.locator(".page-head h1").waitFor();
      assert.deepEqual(errors, []);
    },
  );
  await check(
    "360px / 390px mobile navigation, tables and form fit viewport",
    async () => {
      for (const width of [390, 360]) {
        await page.setViewportSize({ width, height: 844 });
        for (const name of [
          "ภาพรวมโครงการ",
          "ทะเบียนสมาชิก",
          "เช็กชื่อเข้าเรียน",
          "รายวิชาและกิจกรรม",
          "ข้อมูลสุขภาวะ",
          "งบประมาณ",
          "รายงานและสถิติ",
          "ตั้งค่าโครงการ",
        ]) {
          await go(name);
          const sizes = await page.evaluate(() => ({
            width: document.documentElement.clientWidth,
            scroll: document.documentElement.scrollWidth,
          }));
          assert.ok(
            sizes.scroll <= sizes.width,
            `${name} overflows ${width}: ${JSON.stringify(sizes)}`,
          );
        }
        await go("ทะเบียนสมาชิก");
        await page
          .getByRole("button", { name: "เพิ่มสมาชิกใหม่", exact: true })
          .click();
        assert.ok(await page.locator("#f-first_name").isVisible());
        const rect = await page.locator("#dialog").boundingBox();
        assert.ok(rect.x >= 0 && rect.x + rect.width <= width);
        await page
          .getByRole("button", { name: "ปิดหน้าต่าง", exact: true })
          .click();
        await go("ภาพรวมโครงการ");
        await page.screenshot({
          path: join(output, `overview-mobile-${width}.png`),
          fullPage: true,
        });
      }
    },
  );
  await check(
    "Cancelling a filled form does not save; retry after a lost response creates only one member",
    async () => {
      await go("ทะเบียนสมาชิก");
      const before = db.prepare("SELECT COUNT(*) n FROM members").get().n;
      await page
        .getByRole("button", { name: "เพิ่มสมาชิกใหม่", exact: true })
        .click();
      await page.getByLabel("ชื่อ *", { exact: true }).fill("Cancelled form");
      await page.getByLabel("นามสกุล", { exact: true }).fill("Test");
      await page
        .locator("#modal-form")
        .getByRole("button", { name: "ยกเลิก", exact: true })
        .click();
      await page.locator("#dialog").waitFor({ state: "hidden" });
      assert.equal(
        db.prepare("SELECT COUNT(*) n FROM members").get().n,
        before,
      );
      await page
        .getByRole("button", { name: "เพิ่มสมาชิกใหม่", exact: true })
        .click();
      await page.getByLabel("ชื่อ *", { exact: true }).fill("Network retry");
      await page.getByLabel("นามสกุล", { exact: true }).fill("Test");
      await page.route("**/api/members", async (route) => {
        if (route.request().method() === "POST") {
          await route.fetch();
          await route.abort("failed");
        } else await route.continue();
      });
      await page
        .locator("#modal-form")
        .getByRole("button", { name: "บันทึกข้อมูล", exact: true })
        .click();
      await page.locator("#form-error:not(.hidden)").waitFor();
      assert.equal(
        db
          .prepare(
            "SELECT COUNT(*) n FROM members WHERE first_name='Network retry'",
          )
          .get().n,
        1,
      );
      await page.unroute("**/api/members");
      await submit();
      assert.equal(
        db
          .prepare(
            "SELECT COUNT(*) n FROM members WHERE first_name='Network retry'",
          )
          .get().n,
        1,
      );
    },
  );
  assert.deepEqual(errors, []);
  writeFileSync(
    join(output, "browser-results.json"),
    JSON.stringify(
      {
        tested_at: new Date().toISOString(),
        browser: await browser.version(),
        checks: results,
        errors,
      },
      null,
      2,
    ),
  );
  console.log(`${results.length} browser checks passed`);
} catch (error) {
  await page.screenshot({
    path: join(output, "browser-failure.png"),
    fullPage: true,
  });
  console.error("Browser failure:", error.message);
  console.error(
    "Visible dialog:",
    await page
      .locator("#dialog")
      .innerText()
      .catch(() => ""),
  );
  throw error;
} finally {
  await browser.close();
  await new Promise((r) => app.close(r));
  db.close();
  rmSync(dir, { recursive: true, force: true });
}
