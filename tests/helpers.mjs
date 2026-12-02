import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { openDatabase, insert, now, transaction } from "../server/db.mjs";
import { Service } from "../server/service.mjs";
import { hashPassword } from "../server/security.mjs";
export const password = "Test-password-2026!";
const passwordHash = hashPassword(password);
export const dateNow = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const startOfDay = () =>
  new Date(dateNow() + "T00:00:00+07:00").toISOString();
export function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "ongkharak-test-")),
    path = join(dir, "test.sqlite"),
    db = openDatabase(path),
    healthKey = randomBytes(32).toString("hex");
  const id = insert(db, "users", {
    username: "admin",
    display_name: "ผู้ดูแลทดสอบ",
    password_hash: passwordHash,
    role: "admin",
    permissions: JSON.stringify([
      "report.export",
      "health.read",
      "health.write",
      "health.export",
    ]),
    created_at: now(),
  });
  const user = db.prepare("SELECT * FROM users WHERE id=?").get(id),
    s = new Service(db, user, { healthKey });
  const run = (fn) => transaction(db, fn);
  const project = run(() =>
    s.createProject({
      fiscal_year: 2570,
      name: "โครงการสมมติ 2570",
      budget_satang: 20000000,
    }),
  );
  const area = run(() => s.createArea({ name: "ตำบลทดสอบ" })),
    cohort = run(() =>
      s.createCohort({
        project_id: project.id,
        area_id: area.id,
        name: "รุ่นทดสอบ",
      }),
    );
  let next = 0;
  const member = (extra = {}) =>
    run(() =>
      s.createMember({
        project_id: project.id,
        cohort_id: cohort.id,
        first_name: "สมาชิกทดสอบ " + String(++next).padStart(3, "0"),
        last_name: "ทดสอบ",
        effective_from: startOfDay(),
        ...extra,
      }),
    );
  const course = (extra = {}) =>
    run(() =>
      s.createCourse(cohort.id, {
        sequence_no: ++next,
        title: "วิชาทดสอบ " + next,
        domain: "physical",
        ...extra,
      }),
    );
  const session = (c, extra = {}) =>
    run(() =>
      s.createSession(c.id, {
        scheduled_start: startOfDay(),
        scheduled_end: new Date(
          new Date(startOfDay()).getTime() + 23 * 3600000,
        ).toISOString(),
        location: "สถานที่ทดสอบ",
        ...extra,
      }),
    );
  const open = (ss) =>
    run(() => s.sessionAction(ss.id, "open", { version: ss.version }));
  return {
    db,
    dir,
    path,
    s,
    user,
    healthKey,
    project,
    area,
    cohort,
    run,
    member,
    course,
    session,
    open,
    close() {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
