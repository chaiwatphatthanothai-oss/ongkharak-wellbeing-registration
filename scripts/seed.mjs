import { insert, now, transaction } from "../server/db.mjs";
import { hashPassword } from "../server/security.mjs";
import { Service } from "../server/service.mjs";
export const courseTitles = [
  "ขยับกาย คลายเส้น",
  "ศิลปะบนจานอาหาร",
  "หมอประจำตัว รอบรู้เรื่องยา",
  "ปฐมพยาบาลเป็น",
  "จังหวะหัวใจ จังหวะชีวิต",
  "ศิลปะบำบัด ปลดปล่อยอารมณ์",
  "บันทึกแห่งความสุข",
  "ธรรมชาติบำบัดจิตใจ",
  "สื่อสารต่างวัย เข้าใจกันและกัน",
  "รู้ทันโลกสังคมออนไลน์",
  "พลังแห่งความร่วมมือ",
  "ชีวิตที่อยากใช้ต่อจากนี้",
  "สนุกคิด ประลองสมองด้วยบอร์ดเกม",
  "คู่มือการเงิน กฎหมายมรดกสำหรับวัยเก๋า",
  "กฎหมายที่ควรรู้",
  "การพึ่งตนเองและการส่งเสริมรายได้",
];
export function seedDemo(db, password, healthKey) {
  if (process.env.NODE_ENV === "production")
    throw new Error("ห้าม seed demo ใน production");
  if (db.prepare("SELECT 1 FROM users").get())
    throw new Error("Seed ได้เฉพาะฐานข้อมูลว่าง");
  return transaction(db, () => {
    insert(db, "settings", { key: "demo", value: "true" });
    const uid = insert(db, "users", {
      username: "demo",
      display_name: "ผู้จัดการโครงการสาธิต",
      password_hash: hashPassword(password),
      role: "admin",
      permissions: JSON.stringify([
        "report.export",
        "health.read",
        "health.write",
      ]),
      created_at: now(),
    });
    const user = db.prepare("SELECT * FROM users WHERE id=?").get(uid),
      s = new Service(db, user, { healthKey });
    const project = s.createProject({
      fiscal_year: 2570,
      name: "หลักสูตรการพัฒนาสุขภาวะผู้สูงอายุ · สาธิต",
      owner: "ทีมองครักษ์โมเดล (ข้อมูลสมมติ)",
      budget_satang: 20000000,
    });
    const area = s.createArea({
      name: "ตำบลตัวอย่าง",
      district: "องครักษ์",
      province: "นครนายก",
    });
    const cohort = s.createCohort({
      project_id: project.id,
      area_id: area.id,
      name: "รุ่นที่ 1 · ข้อมูลสาธิต",
      capacity: 40,
      curriculum_version: "ร่างหลักสูตร 0.1",
    });
    const policy = s.policy({
      version: "DEMO-ONLY-1",
      purpose: "สาธิตด้วยข้อมูลสมมติเท่านั้น",
      basis_type: "other",
      authority_reference: "ข้อมูลสมมติ ไม่ใช่ฐานการใช้ข้อมูลจริง",
      retention_rule: "ลบฐานสาธิตเมื่อจบการทดลอง",
      contact: "ผู้ดูแลระบบสาธิต",
      approved_by: "บัญชีสาธิต ไม่ใช่การอนุมัติมหาวิทยาลัย",
      valid_from: "2026-01-01",
    });
    const members = [];
    for (let i = 1; i <= 36; i++)
      members.push(
        s.createMember({
          project_id: project.id,
          cohort_id: cohort.id,
          first_name: `ผู้เรียนตัวอย่าง ${String(i).padStart(2, "0")}`,
          last_name: "สมมติ",
          birth_precision: "age_reported",
          reported_age: 60 + (i % 19),
          age_reported_on: "2026-11-01",
          village: `หมู่ ${(i % 4) + 1}`,
          effective_from: "2026-11-01T00:00:00+07:00",
          enrollment_reason: "ข้อมูลสมมติเพื่อสาธิตระบบ",
        }),
      );
    const courses = courseTitles.map((title, i) =>
      s.createCourse(cohort.id, {
        title,
        sequence_no: i + 1,
        domain: ["physical", "mental", "social", "wisdom"][Math.floor(i / 4)],
        faculty: null,
        instructors: null,
        objectives: "รายละเอียดรอตรวจทานจากผู้รับผิดชอบหลักสูตร",
        review_note:
          i === 14
            ? "ชื่อวิชาและกิจกรรมในต้นฉบับไม่สอดคล้องกัน ต้องตรวจทานก่อนใช้จริง"
            : "ชื่อและรายละเอียดเป็นร่าง ต้องตรวจทาน",
        status: "draft",
      }),
    );
    const sessions = courses.map((c, i) => {
      const d = new Date(Date.UTC(2026, 10, 11 + i * 7, 2));
      return s.createSession(c.id, {
        scheduled_start: d.toISOString(),
        scheduled_end: new Date(+d + 3 * 3600000).toISOString(),
        location: "ศูนย์การเรียนรู้ชุมชน (สถานที่สมมติ)",
      });
    });
    for (let i = 0; i < 4; i++) {
      // Explicit demo fixtures bypass real-time rules, never production seeding.
      db.prepare("UPDATE sessions SET status='open' WHERE id=?").run(
        sessions[i].id,
      );
      for (let j = 0; j < (i < 3 ? 34 : 26); j++)
        insert(db, "attendance", {
          session_id: sessions[i].id,
          enrollment_id: members[j].enrollment.id,
          status: i < 3 && j % 13 === 0 ? "excused" : "present",
          event_at: i < 3 && j % 13 === 0 ? null : sessions[i].scheduled_start,
          recorded_at: now(),
          recorded_by: uid,
          source: "manual",
          reason: "ข้อมูลสมมติสำหรับสาธิต",
        });
      if (i < 3)
        s.sessionAction(sessions[i].id, "close", {
          version: 1,
          reason: "ปิดครั้งเรียนสาธิต",
          confirmed_absences: [],
        });
    }
    for (const c of courses)
      s.allocate({
        project_id: project.id,
        scope: "course",
        course_id: c.id,
        amount_satang: 1000000,
        reason: "วงเงินสมมติ",
      });
    s.allocate({
      project_id: project.id,
      scope: "central",
      amount_satang: 2000000,
      reason: "วงเงินสมมติ",
    });
    const a = s.addSubactivity(sessions[3].id, {
      title: "ฝึกปฐมพยาบาลเบื้องต้น",
      lead_name: "รอระบุผู้สอน",
    });
    s.addSubactivity(sessions[3].id, {
      title: "เรียนรู้การใช้อุปกรณ์ช่วยเดิน",
    });
    s.allocate({
      project_id: project.id,
      scope: "subactivity",
      subactivity_id: a.id,
      amount_satang: 350000,
      reason: "วงเงินย่อยสมมติ",
    });
    for (const [i, c] of courses.slice(0, 4).entries()) {
      const e = s.createExpense({
        project_id: project.id,
        scope: "course",
        course_id: c.id,
        category: "วัสดุกิจกรรม (สมมติ)",
        spent_on: "2026-11-11",
        description: `วัสดุการเรียนรู้ครั้งที่ ${i + 1} · สาธิต`,
        amount_satang: 650000,
      });
      if (i < 3) s.expenseAction(e.id, "post", { version: e.version });
    }
    for (const m of members.slice(0, 25))
      s.addHealth(m.id, {
        policy_id: policy.id,
        recorded_on: "2026-11-11",
        source_type: "self",
        topics: [
          {
            topic: "chronic_condition",
            response_state: m.id % 4 === 0 ? "yes" : "unknown",
            detail: m.id % 4 === 0 ? "ข้อมูลที่ได้รับแจ้ง (สมมติ)" : null,
          },
          {
            topic: "support",
            response_state: m.id % 6 === 0 ? "yes" : "not_asked",
            detail: m.id % 6 === 0 ? "ต้องการที่นั่งใกล้ทางเข้า (สมมติ)" : null,
          },
        ],
      });
    return { project, cohort, user };
  });
}
