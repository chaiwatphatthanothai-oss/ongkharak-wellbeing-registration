import test from "node:test";
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { backup, DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { fixture, dateNow, startOfDay } from "./helpers.mjs";
import { Service, csvReport } from "../server/service.mjs";
import { insert, now } from "../server/db.mjs";
const expectCode = (fn, code) => assert.throws(fn, (e) => e.code === code);
function spec(name, fn) {
  test(name, async () => {
    const f = fixture();
    try {
      await fn(f);
    } finally {
      f.close();
    }
  });
}

spec(
  "M01/M03/M04/M05 — numbering follows explicit fiscal project and retains permanent membership",
  (f) => {
    const a = f.member();
    assert.equal(a.member_number, "70-001");
    const area2 = f.run(() => f.s.createArea({ name: "อีกตำบล" })),
      c2 = f.run(() =>
        f.s.createCohort({
          project_id: f.project.id,
          area_id: area2.id,
          name: "รุ่นอื่น",
        }),
      );
    assert.equal(f.member({ cohort_id: c2.id }).member_number, "70-002");
    const p = f.run(() =>
        f.s.createProject({ fiscal_year: 2571, name: "ปีใหม่" }),
      ),
      c = f.run(() =>
        f.s.createCohort({
          project_id: p.id,
          area_id: f.area.id,
          name: "รุ่นปีใหม่",
        }),
      );
    assert.equal(
      f.member({ project_id: p.id, cohort_id: c.id }).member_number,
      "71-001",
    );
    const e = f.run(() => f.s.enroll(c.id, { member_id: a.id }));
    assert.equal(e.member_id, a.id);
    assert.equal(f.s.member(a.id).member_number, "70-001");
  },
);
spec(
  "M02 — 20 real concurrent SQLite writers reserve unique numbers",
  async (f) => {
    const file = new URL("./number-worker.mjs", import.meta.url);
    const results = await Promise.all(
      Array.from(
        { length: 20 },
        (_, i) =>
          new Promise((resolve, reject) => {
            const w = new Worker(file, {
              workerData: {
                path: f.path,
                user: f.user,
                index: i,
                project: f.project.id,
                cohort: f.cohort.id,
              },
            });
            w.once("message", resolve);
            w.once("error", reject);
            w.once("exit", (code) => {
              if (code) reject(Error("Worker exited " + code));
            });
          }),
      ),
    );
    assert.equal(new Set(results).size, 20);
    assert.equal(f.s.one("SELECT COUNT(*) n FROM members").n, 20);
    assert.equal(
      f.s.one("SELECT next_sequence FROM member_counters").next_sequence,
      21,
    );
  },
);
spec(
  "M08/M09 — duplicate review without merging, shared family phone allowed",
  (f) => {
    const a = f.member({ first_name: "ใจดี", phone: "0800000000" });
    expectCode(
      () => f.member({ first_name: "ใจดี", phone: "0800000000" }),
      "DUPLICATE_CANDIDATE",
    );
    const b = f.member({
      first_name: "ใจดี",
      phone: "0800000000",
      duplicate_reason: "ตรวจแล้วเป็นคนละบุคคล",
    });
    assert.notEqual(a.id, b.id);
    assert.equal(b.member_number, "70-002");
  },
);
spec(
  "M10 — partial birth precision does not invent dates; explicit no surname supported",
  (f) => {
    const a = f.member({
      birth_precision: "year_only",
      birth_year_be: 2490,
      last_name: "",
      no_last_name: true,
    });
    assert.equal(a.birth_date, null);
    assert.equal(a.birth_year_be, 2490);
    const b = f.member({
      birth_precision: "age_reported",
      reported_age: 70,
      age_reported_on: dateNow(),
    });
    assert.equal(b.birth_date, null);
    assert.equal(b.age_reported_on, dateNow());
    expectCode(
      () => f.member({ birth_precision: "exact", birth_date: "2026-02-30" }),
      "VALIDATION_ERROR",
    );
    expectCode(() => f.member({ last_name: "" }), "VALIDATION_ERROR");
  },
);
spec(
  "M11/M12 — never reuse inactive numbers; sequences expand beyond 999",
  (f) => {
    const a = f.member();
    f.run(() =>
      f.s.editMember(a.id, {
        version: a.version,
        status: "inactive",
        reason: "ยุติทะเบียนทดสอบ",
      }),
    );
    assert.equal(f.member().member_number, "70-002");
    f.db.prepare("UPDATE member_counters SET next_sequence=1000").run();
    assert.equal(f.member().member_number, "70-1000");
    expectCode(
      () =>
        f.run(() =>
          f.s.editMember(a.id, {
            version: 2,
            member_number: "70-500",
            reason: "ทดสอบ",
          }),
        ),
      "READONLY_FIELD",
    );
  },
);
spec("Century collisions stop numbering and rollback counter", (f) => {
  f.member();
  const p = f.run(() =>
    f.s.createProject({ fiscal_year: 2670, name: "ศตวรรษถัดไป" }),
  );
  expectCode(
    () => f.member({ project_id: p.id, cohort_id: undefined }),
    "NUMBER_FORMAT_CONFLICT",
  );
  assert.equal(
    f.s.one("SELECT * FROM member_counters WHERE fiscal_year=2670"),
    undefined,
  );
});
spec("M13 — matching final digits requires explicit person selection", (f) => {
  f.member();
  const p = f.run(() =>
    f.s.createProject({ fiscal_year: 2569, name: "ปีก่อน" }),
  );
  const old = f.member({ project_id: p.id, cohort_id: undefined });
  f.run(() => f.s.enroll(f.cohort.id, { member_id: old.id }));
  const r = f.s.members("001", f.cohort.id);
  assert.equal(r.items.length, 2);
  assert.equal(r.requires_selection, true);
});
spec(
  "M14/H01 — cohort assignments enforce object-level scope and health permission",
  (f) => {
    const p = f.run(() =>
        f.s.createProject({ fiscal_year: 2571, name: "นอกสิทธิ์" }),
      ),
      c = f.run(() =>
        f.s.createCohort({
          project_id: p.id,
          area_id: f.area.id,
          name: "นอกสิทธิ์",
        }),
      ),
      m = f.member({ project_id: p.id, cohort_id: c.id });
    const id = f.run(() =>
      f.s.createUser({
        username: "staff",
        display_name: "เจ้าหน้าที่",
        password: "test-password-long",
        role: "staff",
        assignments: [{ cohort_id: f.cohort.id }],
      }),
    ).id;
    const staff = new Service(f.db, f.s.get("users", id), {
      healthKey: f.healthKey,
    });
    assert.equal(staff.members().items.length, 0);
    expectCode(() => staff.member(m.id), "OUT_OF_SCOPE");
    expectCode(() => staff.health(m.id), "HEALTH_ACCESS_DENIED");
    expectCode(() => staff.budget(f.project.id), "FORBIDDEN");
  },
);
spec(
  "Atomic member plus enrollment rolls back numbering on invalid effective date",
  (f) => {
    expectCode(
      () => f.member({ effective_from: "invalid" }),
      "VALIDATION_ERROR",
    );
    assert.equal(f.s.one("SELECT COUNT(*) n FROM members").n, 0);
    assert.equal(f.member().member_number, "70-001");
  },
);
spec(
  "A01–A04 — enrollment and attendance are unique and repeated check-in preserves time",
  (f) => {
    const m = f.member(),
      c = f.course(),
      ss = f.open(f.session(c));
    const again = f.run(() => f.s.enroll(f.cohort.id, { member_id: m.id }));
    assert.equal(again.id, m.enrollment.id);
    const a = f.run(() =>
      f.s.checkIn(ss.id, { enrollment_id: m.enrollment.id }),
    );
    const b = f.run(() =>
      f.s.checkIn(ss.id, { enrollment_id: m.enrollment.id }),
    );
    assert.equal(a.id, b.id);
    assert.equal(a.event_at, b.event_at);
    assert.equal(b.already_registered, true);
    assert.equal(a.source, "live");
    assert.equal(a.recorded_by, f.user.id);
    assert.throws(
      () =>
        insert(f.db, "attendance", {
          ...Object.fromEntries(
            Object.entries(a).filter(
              ([k]) => !["id", "already_registered"].includes(k),
            ),
          ),
        }),
      /UNIQUE/,
    );
  },
);
spec(
  "A05–A08 — wrong cohorts, withdrawn and late enrollments excluded; unrecorded stays distinct",
  (f) => {
    const m = f.member({
        effective_from: "2026-01-01T00:00:00Z",
        enrollment_reason: "ข้อมูลย้อนหลัง",
      }),
      c = f.course(),
      ss = f.open(f.session(c));
    f.run(() =>
      f.s.changeEnrollment(m.enrollment.id, {
        version: 1,
        status: "withdrawn",
        effective_at: "2026-02-01T00:00:00Z",
        reason: "ถอนก่อนเรียน",
      }),
    );
    expectCode(
      () => f.run(() => f.s.checkIn(ss.id, { enrollment_id: m.enrollment.id })),
      "ENROLLMENT_NOT_ELIGIBLE",
    );
    const late = f.member({
      effective_from: new Date(Date.now() + 86400000).toISOString(),
    });
    assert.equal(f.s.roster(ss.id).items.length, 0);
    const good = f.member();
    assert.equal(f.s.roster(ss.id).counts.unrecorded, 1);
    assert.equal(f.s.roster(ss.id).items[0].attendance, null);
    const c2 = f.run(() =>
      f.s.createCohort({
        project_id: f.project.id,
        area_id: f.area.id,
        name: "อีกกลุ่ม",
      }),
    );
    const other = f.member({ cohort_id: c2.id });
    expectCode(
      () =>
        f.run(() => f.s.checkIn(ss.id, { enrollment_id: other.enrollment.id })),
      "MEMBER_NOT_ENROLLED",
    );
    const closed = f.run(() =>
      f.s.sessionAction(ss.id, "close", {
        version: ss.version,
        reason: "ตรวจแล้ว",
        confirmed_absences: [
          { enrollment_id: good.enrollment.id, status: "absent" },
        ],
      }),
    );
    assert.equal(closed.status, "closed");
    assert.equal(f.s.roster(ss.id).items.length, 1);
    assert.equal(f.s.one("SELECT COUNT(*) n FROM attendance").n, 1);
    assert.equal(f.s.roster(ss.id).items[0].attendance.status, "absent");
  },
);
spec(
  "A09 — close racing with check-in cannot overwrite present, and close is atomic",
  (f) => {
    const a = f.member(),
      b = f.member(),
      ss = f.open(f.session(f.course()));
    f.run(() => f.s.checkIn(ss.id, { enrollment_id: a.enrollment.id }));
    expectCode(
      () =>
        f.run(() =>
          f.s.sessionAction(ss.id, "close", {
            version: ss.version,
            reason: "ตรวจชื่อ",
            confirmed_absences: [
              { enrollment_id: b.enrollment.id, status: "absent" },
              { enrollment_id: a.enrollment.id, status: "absent" },
            ],
          }),
        ),
      "ATTENDANCE_CONFLICT",
    );
    assert.equal(f.s.one("SELECT COUNT(*) n FROM attendance").n, 1);
    assert.equal(f.s.session(ss.id).status, "open");
    assert.equal(f.s.roster(ss.id).counts.present, 1);
  },
);
spec(
  "A10–A13 — manual unknown time, correction history, stale writes, and closed-session rejection",
  (f) => {
    const m = f.member(),
      ss = f.open(f.session(f.course()));
    const a = f.run(() =>
      f.s.checkIn(ss.id, {
        enrollment_id: m.enrollment.id,
        source: "manual",
        event_at: null,
        manual_reason: "ทราบว่ามาแต่ไม่ทราบเวลา",
      }),
    );
    assert.equal(a.event_at, null);
    assert.ok(a.recorded_at);
    f.run(() =>
      f.s.correctAttendance(a.id, {
        version: a.version,
        status: "excused",
        reason: "แก้รายการผิด",
      }),
    );
    expectCode(
      () =>
        f.run(() =>
          f.s.correctAttendance(a.id, {
            version: a.version,
            status: "present",
            reason: "เก่า",
          }),
        ),
      "VERSION_CONFLICT",
    );
    assert.equal(f.s.one("SELECT COUNT(*) n FROM attendance_revisions").n, 1);
    expectCode(
      () => f.run(() => f.s.checkIn(ss.id, { enrollment_id: m.enrollment.id })),
      "NEEDS_CORRECTION",
    );
    f.run(() =>
      f.s.sessionAction(ss.id, "close", {
        version: ss.version,
        reason: "ปิดหลังตรวจ",
      }),
    );
    expectCode(
      () => f.run(() => f.s.checkIn(ss.id, { enrollment_id: m.enrollment.id })),
      "SESSION_NOT_OPEN",
    );
    expectCode(
      () =>
        f.run(() =>
          f.s.sessionAction(ss.id, "reopen", { version: 3, reason: "" }),
        ),
      "VALIDATION_ERROR",
    );
  },
);
spec(
  "A15 — reschedule preserves previous time and disallows editing started sessions",
  (f) => {
    const ss = f.session(f.course());
    const edited = f.run(() =>
      f.s.editSession(ss.id, {
        version: ss.version,
        location: "สถานที่ใหม่",
        reason: "เปลี่ยนสถานที่",
      }),
    );
    const revision = f.s.one(
      "SELECT * FROM entity_revisions WHERE resource_type='session'",
    );
    assert.equal(JSON.parse(revision.previous_json).location, "สถานที่ทดสอบ");
    f.open(edited);
    expectCode(
      () =>
        f.run(() =>
          f.s.editSession(ss.id, {
            version: 3,
            location: "เปลี่ยนอีก",
            reason: "ทดสอบ",
          }),
        ),
      "SESSION_STARTED",
    );
  },
);
spec(
  "A16/A17/R01 — makeup attendance counts events but distinct course credit and people",
  (f) => {
    const m = f.member(),
      c = f.course(),
      s1 = f.open(f.session(c)),
      s2 = f.open(f.session(c, { type: "makeup", makeup_for_id: s1.id }));
    for (const s of [s1, s2])
      f.run(() => f.s.checkIn(s.id, { enrollment_id: m.enrollment.id }));
    const c2 = f.run(() =>
      f.s.createCohort({
        project_id: f.project.id,
        area_id: f.area.id,
        name: "รุ่นสอง",
      }),
    );
    const e = f.run(() =>
      f.s.enroll(c2.id, { member_id: m.id, effective_from: startOfDay() }),
    );
    const course = f.run(() =>
      f.s.createCourse(c2.id, {
        sequence_no: 1,
        title: "วิชาอีกรุ่น",
        domain: "wisdom",
      }),
    );
    const ss = f.open(f.session(course));
    f.run(() => f.s.checkIn(ss.id, { enrollment_id: e.id }));
    const r = f.s.report({ project_id: f.project.id });
    assert.equal(r.summary.participants, 1);
    assert.equal(r.summary.attendances, 3);
    assert.equal(r.members[0].attended_courses, 2);
    assert.match(r.definitions.completion, /ยังไม่กำหนด/);
  },
);
spec(
  "Reports exclude planned future and cancelled sessions, keep missing separate, and align filters with CSV",
  (f) => {
    const m = f.member({ first_name: "=SUM(A1:A9)" }),
      c = f.course(),
      ss = f.open(f.session(c));
    f.run(() => f.s.checkIn(ss.id, { enrollment_id: m.enrollment.id }));
    f.session(c);
    const r = f.s.report({
      project_id: f.project.id,
      cohort_id: f.cohort.id,
      from: dateNow(),
      to: dateNow(),
    });
    assert.equal(r.sessions.length, 1);
    assert.equal(r.summary.eligible, 1);
    assert.equal(r.summary.unrecorded, 0);
    const csv = csvReport(r);
    assert.ok(csv.startsWith("\uFEFF"));
    assert.ok(csv.includes("'=SUM(A1:A9)"));
    assert.ok(csv.includes("'70-001"));
    f.run(() =>
      f.s.sessionAction(ss.id, "cancel", {
        version: ss.version,
        reason: "ยกเลิก",
      }),
    );
    assert.equal(
      f.s.report({ project_id: f.project.id }).summary.attendances,
      0,
    );
  },
);
spec(
  "H02–H06/H09/H12 — health snapshots encrypted, immutable, separate, and missing is not healthy",
  (f) => {
    const m = f.member();
    expectCode(
      () =>
        f.run(() =>
          f.s.addHealth(m.id, {
            recorded_on: dateNow(),
            policy_id: 999,
            source_type: "self",
            topics: [],
          }),
        ),
      "NOT_FOUND",
    );
    const p = f.run(() =>
      f.s.policy({
        version: "test-1",
        purpose: "ทดสอบข้อมูลสมมติ",
        basis_type: "other",
        authority_reference: "ฐานสมมติ",
        retention_rule: "ลบหลังทดสอบ",
        contact: "ทีมทดสอบ",
        approved_by: "ผู้ทดสอบ",
        valid_from: "2026-01-01",
      }),
    );
    f.run(() =>
      f.s.addHealth(m.id, {
        recorded_on: dateNow(),
        policy_id: p.id,
        source_type: "self",
        topics: [
          {
            topic: "chronic_condition",
            response_state: "yes",
            detail: "PRIVATE_HEALTH_SENTINEL",
          },
        ],
      }),
    );
    f.run(() =>
      f.s.addHealth(m.id, {
        recorded_on: dateNow(),
        policy_id: p.id,
        source_type: "family",
        topics: [{ topic: "chronic_condition", response_state: "unknown" }],
      }),
    );
    const health = f.s.health(m.id);
    assert.equal(health.items.length, 2);
    assert.equal(health.items[0].verification_status, "reported");
    assert.equal(health.items[0].topics[1].response_state, "not_asked");
    assert.equal(health.items[1].topics[0].detail, "PRIVATE_HEALTH_SENTINEL");
    assert.ok(!JSON.stringify(f.s.members()).includes("PRIVATE_HEALTH"));
    assert.ok(
      !JSON.stringify(f.s.all("SELECT * FROM health_snapshots")).includes(
        "PRIVATE_HEALTH",
      ),
    );
    assert.ok(
      !JSON.stringify(f.s.all("SELECT * FROM audit_events")).includes(
        "PRIVATE_HEALTH",
      ),
    );
    assert.equal(health.assessment_status, "not_configured");
    expectCode(
      () =>
        f.run(() =>
          f.s.addHealth(m.id, {
            recorded_on: dateNow(),
            policy_id: p.id,
            source_type: "self",
            topics: [
              {
                topic: "drug_allergy",
                response_state: "unknown",
                detail: "not allowed",
              },
            ],
          }),
        ),
      "VALIDATION_ERROR",
    );
  },
);
spec(
  "H07/H08/H11 — consent authority checked; withdrawal blocks access, keeps history, creates review",
  (f) => {
    const m = f.member(),
      p = f.run(() =>
        f.s.policy({
          version: "consent-1",
          purpose: "สุขภาพสมมติ",
          basis_type: "consent",
          authority_reference: "นโยบายทดสอบ",
          retention_rule: "ทดสอบเท่านั้น",
          contact: "ทีมทดสอบ",
          approved_by: "ผู้ทดสอบ",
          valid_from: "2026-01-01",
        }),
      );
    const payload = {
      recorded_on: dateNow(),
      policy_id: p.id,
      source_type: "family",
      topics: [],
    };
    expectCode(
      () => f.run(() => f.s.addHealth(m.id, payload)),
      "CONSENT_SCOPE_INACTIVE",
    );
    expectCode(
      () =>
        f.run(() =>
          f.s.addConsent(m.id, {
            policy_id: p.id,
            representative_name: "ญาติ",
          }),
        ),
      "AUTHORITY_REQUIRED",
    );
    const consent = f.run(() =>
      f.s.addConsent(m.id, {
        policy_id: p.id,
        given_at: now(),
        capture_method: "เอกสาร",
        evidence_ref: "test-doc",
      }),
    );
    f.run(() => f.s.addHealth(m.id, payload));
    f.run(() =>
      f.s.withdrawConsent(consent.id, { reason: "สมาชิกถอนขอบเขตสุขภาพ" }),
    );
    assert.equal(f.s.health(m.id).items[0].restricted, true);
    assert.equal(f.s.one("SELECT COUNT(*) n FROM health_snapshots").n, 1);
    assert.equal(f.s.one("SELECT COUNT(*) n FROM data_requests").n, 1);
    const limited = new Service(
      f.db,
      { ...f.user, permissions: '["health.read"]' },
      { healthKey: f.healthKey },
    );
    expectCode(
      () =>
        limited.dispatch(
          "POST",
          `/members/${m.id}/health-export`,
          { reason: "ทดสอบ" },
          {},
        ),
      "HEALTH_ACCESS_DENIED",
    );
  },
);
spec(
  "B01/B02 — child budgets never double count parent; expense belongs to one project and course",
  (f) => {
    const c = f.course(),
      ss = f.session(c),
      a = f.run(() => f.s.addSubactivity(ss.id, { title: "กิจกรรม A" })),
      b = f.run(() => f.s.addSubactivity(ss.id, { title: "กิจกรรม B" }));
    for (const body of [
      { scope: "course", course_id: c.id, amount_satang: 2000000 },
      { scope: "subactivity", subactivity_id: a.id, amount_satang: 800000 },
      { scope: "subactivity", subactivity_id: b.id, amount_satang: 700000 },
    ])
      f.run(() =>
        f.s.allocate({ project_id: f.project.id, reason: "ทดสอบ", ...body }),
      );
    assert.equal(f.s.budget(f.project.id).allocated_satang, 2000000);
    const e = f.run(() =>
      f.s.createExpense({
        project_id: f.project.id,
        scope: "subactivity",
        subactivity_id: a.id,
        category: "วัสดุ",
        spent_on: dateNow(),
        description: "ทดสอบ",
        amount_satang: 350000,
      }),
    );
    f.run(() => f.s.expenseAction(e.id, "post", { version: 1 }));
    assert.equal(f.s.budget(f.project.id).spent_satang, 350000);
    assert.equal(
      f.s.one(
        "SELECT SUM(amount_satang) total FROM expenses WHERE course_id=? AND status='posted'",
        c.id,
      ).total,
      350000,
    );
  },
);
spec(
  "B03–B09 — integer cents, idempotent posting, draft/void excluded, null distinct from zero",
  (f) => {
    const create = (amount) =>
      f.run(() =>
        f.s.createExpense({
          project_id: f.project.id,
          scope: "central",
          category: "ทดสอบ",
          spent_on: dateNow(),
          description: "ทดสอบ",
          amount_satang: amount,
        }),
      );
    const a = create(10),
      b = create(20),
      draft = create(100);
    for (const e of [a, b])
      f.run(() => f.s.expenseAction(e.id, "post", { version: 1 }));
    f.run(() => f.s.expenseAction(a.id, "post", { version: 1 }));
    assert.equal(f.s.budget(f.project.id).spent_satang, 30);
    f.run(() =>
      f.s.expenseAction(a.id, "void", { version: 2, reason: "ผิดรายการ" }),
    );
    assert.equal(f.s.budget(f.project.id).spent_satang, 20);
    const p = f.run(() =>
      f.s.createProject({ fiscal_year: 2571, name: "งบว่าง" }),
    );
    assert.equal(f.s.budget(p.id).remaining_satang, null);
    const expensive = create(30000000);
    expectCode(
      () =>
        f.run(() => f.s.expenseAction(expensive.id, "post", { version: 1 })),
      "BUDGET_EXCEEDED",
    );
    f.run(() =>
      f.s.editProject(f.project.id, {
        version: 1,
        overspend_policy: "reason",
        reason: "นโยบายทดสอบ",
      }),
    );
    f.run(() =>
      f.s.expenseAction(expensive.id, "post", {
        version: 1,
        reason: "อนุมัติกรณีทดสอบ",
      }),
    );
    assert.ok(f.s.budget(f.project.id).remaining_satang < 0);
  },
);
spec(
  "B06 — conflicting course/project and cross-project activity rejected",
  (f) => {
    const c = f.course(),
      ss = f.session(c),
      a = f.run(() => f.s.addSubactivity(ss.id, { title: "กิจกรรม" })),
      p = f.run(() =>
        f.s.createProject({ fiscal_year: 2571, name: "อีกโครงการ" }),
      );
    expectCode(
      () =>
        f.run(() =>
          f.s.createExpense({
            project_id: p.id,
            scope: "subactivity",
            subactivity_id: a.id,
            category: "test",
            spent_on: dateNow(),
            description: "test",
            amount_satang: 100,
          }),
        ),
      "INVALID_EXPENSE_SCOPE",
    );
  },
);
spec(
  "Backup restores relational data and health decryption with separate key",
  async (f) => {
    const member = f.member();
    const policy = f.run(() =>
      f.s.policy({
        version: "restore-test",
        purpose: "Synthetic restore test",
        basis_type: "other",
        authority_reference: "Test only",
        retention_rule: "Delete after test",
        contact: "Tester",
        approved_by: "Tester",
        valid_from: "2026-01-01",
      }),
    );
    f.run(() =>
      f.s.addHealth(member.id, {
        policy_id: policy.id,
        recorded_on: dateNow(),
        source_type: "self",
        topics: [
          {
            topic: "support",
            response_state: "yes",
            detail: "Encrypted restore sentinel",
          },
        ],
      }),
    );
    const file = join(f.dir, "backup.sqlite");
    await backup(f.db, file);
    const restored = new DatabaseSync(file);
    assert.equal(
      restored.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    assert.equal(restored.prepare("PRAGMA foreign_key_check").all().length, 0);
    assert.equal(
      restored.prepare("SELECT member_number FROM members").get().member_number,
      member.member_number,
    );
    const restoredService = new Service(restored, f.user, {
      healthKey: f.healthKey,
    });
    assert.equal(
      restoredService
        .health(member.id)
        .items[0].topics.find((x) => x.topic === "support").detail,
      "Encrypted restore sentinel",
    );
    restored.close();
  },
);
spec("Audit and member-number constraints block direct mutation", (f) => {
  const m = f.member();
  assert.throws(
    () => f.db.prepare("UPDATE audit_events SET reason=?").run("tamper"),
    /append only/,
  );
  assert.throws(
    () =>
      f.db
        .prepare("UPDATE members SET member_number=? WHERE id=?")
        .run("70-999", m.id),
    /immutable/,
  );
});
