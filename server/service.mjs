import { insert, update, audit, now } from "./db.mjs";
import { digest, hashPassword, encrypt, decrypt } from "./security.mjs";
import { activityOptions, activityRoster, activityCsv } from "./activity-report.mjs";
import {
  fail,
  text,
  integer,
  choice,
  date,
  instant,
  version,
  reason,
  satang,
} from "./validation.mjs";

const healthTopics = [
  "chronic_condition",
  "drug_allergy",
  "food_allergy",
  "other_allergy",
  "medications",
  "mobility",
  "vision",
  "hearing",
  "support",
];
const healthStates = ["yes", "none_known", "unknown", "not_asked", "declined"];
const permissions = [
  "health.read",
  "health.write",
  "health.export",
  "attendance.correct",
  "report.export",
  "course.write",
];
const bangkokDate = (value) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));

export class Service {
  constructor(db, user, config = {}) {
    this.db = db;
    this.user = user;
    this.config = config;
  }
  all(sql, ...args) {
    return this.db.prepare(sql).all(...args);
  }
  one(sql, ...args) {
    return this.db.prepare(sql).get(...args);
  }
  get(table, id) {
    const row = this.one(`SELECT * FROM ${table} WHERE id=?`, Number(id));
    if (!row) fail(404, "NOT_FOUND", "ไม่พบข้อมูลที่ต้องการ");
    return row;
  }
  log(action, type, id, why, meta) {
    audit(this.db, this.user, action, type, id, why, meta);
  }
  revision(type, row, why) {
    insert(this.db, "entity_revisions", {
      resource_type: type,
      resource_id: row.id,
      previous_version: row.version,
      previous_json: JSON.stringify(row),
      reason: reason(why),
      actor_id: this.user.id,
      occurred_at: now(),
    });
  }
  has(permission) {
    return JSON.parse(this.user.permissions).includes(permission);
  }
  require(permission) {
    if (!this.has(permission))
      fail(
        403,
        permission.startsWith("health.") ? "HEALTH_ACCESS_DENIED" : "FORBIDDEN",
        "บัญชีนี้ไม่มีสิทธิ์ดำเนินการ",
      );
  }
  admin() {
    if (this.user.role !== "admin")
      fail(403, "FORBIDDEN", "ต้องใช้สิทธิ์ผู้ดูแลระบบ");
  }
  manager() {
    if (!["admin", "manager"].includes(this.user.role))
      fail(403, "FORBIDDEN", "ต้องใช้สิทธิ์ผู้จัดการโครงการ");
  }
  canProject(id) {
    return (
      this.user.role === "admin" ||
      !!this.one(
        "SELECT 1 FROM assignments WHERE user_id=? AND project_id=?",
        this.user.id,
        id,
      )
    );
  }
  canCohort(id) {
    const c = this.get("cohorts", id);
    return (
      this.canProject(c.project_id) ||
      !!this.one(
        "SELECT 1 FROM assignments WHERE user_id=? AND cohort_id=?",
        this.user.id,
        c.id,
      )
    );
  }
  project(id) {
    const p = this.get("projects", id);
    if (!this.canProject(p.id))
      fail(403, "OUT_OF_SCOPE", "โครงการนี้อยู่นอกขอบเขตสิทธิ์");
    return p;
  }
  cohort(id) {
    const c = this.get("cohorts", id);
    if (!this.canCohort(c.id))
      fail(403, "OUT_OF_SCOPE", "รุ่นนี้อยู่นอกขอบเขตสิทธิ์");
    return c;
  }
  course(id) {
    const c = this.get("courses", id);
    this.cohort(c.cohort_id);
    return c;
  }
  session(id) {
    const s = this.get("sessions", id);
    this.course(s.course_id);
    return s;
  }
  member(id) {
    const m = this.get("members", id);
    if (
      this.canProject(m.first_project_id) ||
      this.all(
        "SELECT cohort_id FROM enrollments WHERE member_id=?",
        m.id,
      ).some((e) => this.canCohort(e.cohort_id))
    )
      return m;
    fail(403, "OUT_OF_SCOPE", "สมาชิกนี้อยู่นอกขอบเขตสิทธิ์");
  }
  correct() {
    if (!["admin", "manager"].includes(this.user.role))
      this.require("attendance.correct");
  }
  metadata() {
    const cohorts = this.all(
      "SELECT c.*,a.name area_name,p.fiscal_year FROM cohorts c JOIN areas a ON a.id=c.area_id JOIN projects p ON p.id=c.project_id",
    ).filter((c) => this.canCohort(c.id));
    const projects = this.all(
      "SELECT * FROM projects ORDER BY fiscal_year DESC,id DESC",
    )
      .filter(
        (p) =>
          this.canProject(p.id) || cohorts.some((c) => c.project_id === p.id),
      )
      .map((p) =>
        this.user.role === "staff" ? { ...p, budget_satang: undefined } : p,
      );
    return {
      user: {
        id: this.user.id,
        display_name: this.user.display_name,
        username: this.user.username,
        role: this.user.role,
        permissions: JSON.parse(this.user.permissions),
      },
      projects,
      cohorts,
      areas: this.all("SELECT * FROM areas ORDER BY name"),
      demo: !!this.one(
        "SELECT 1 FROM settings WHERE key='demo' AND value='true'",
      ),
      health_configured:
        !!this.config.healthKey && !!this.one("SELECT 1 FROM privacy_policies"),
      assessment_configured: false,
    };
  }
  createProject(b) {
    this.admin();
    const id = insert(this.db, "projects", {
      fiscal_year: integer(b.fiscal_year, "ปีงบประมาณ พ.ศ.", 2400, 2999),
      name: text(b.name, "ชื่อโครงการ", { required: true }),
      owner: text(b.owner, "ผู้รับผิดชอบ"),
      budget_satang: satang(b.budget_satang, true),
      overspend_policy: choice(
        b.overspend_policy || "block",
        ["block", "reason"],
        "นโยบายเกินงบ",
      ),
      status: "draft",
    });
    this.log("create", "project", id);
    return this.get("projects", id);
  }
  editProject(id, b) {
    this.manager();
    const p = this.project(id);
    version(p, b.version);
    const why = reason(b.reason);
    this.revision("project", p, why);
    update(this.db, "projects", p.id, {
      name: text(b.name ?? p.name, "ชื่อโครงการ", { required: true }),
      owner: text(b.owner ?? p.owner, "ผู้รับผิดชอบ"),
      budget_satang:
        b.budget_satang === undefined
          ? p.budget_satang
          : satang(b.budget_satang, true),
      overspend_policy: choice(
        b.overspend_policy ?? p.overspend_policy,
        ["block", "reason"],
        "นโยบายเกินงบ",
      ),
      status: choice(
        b.status ?? p.status,
        ["draft", "active", "closed"],
        "สถานะ",
      ),
      version: p.version + 1,
    });
    this.log("update", "project", id, why, {
      previous_budget_satang: p.budget_satang,
    });
    return this.get("projects", id);
  }
  createArea(b) {
    this.admin();
    const id = insert(this.db, "areas", {
      name: text(b.name, "ชื่อตำบล", { required: true }),
      district: text(b.district, "อำเภอ"),
      province: text(b.province, "จังหวัด"),
    });
    this.log("create", "area", id);
    return this.get("areas", id);
  }
  createCohort(b) {
    this.manager();
    this.project(b.project_id);
    this.get("areas", b.area_id);
    const start = date(b.start_date, "วันเริ่ม", true),
      end = date(b.end_date, "วันสิ้นสุด", true);
    if (start && end && end < start)
      fail(422, "VALIDATION_ERROR", "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม");
    const id = insert(this.db, "cohorts", {
      project_id: b.project_id,
      area_id: b.area_id,
      name: text(b.name, "ชื่อรุ่น", { required: true }),
      start_date: start,
      end_date: end,
      capacity: integer(b.capacity, "จำนวนเป้าหมาย", 1, 100000, true),
      curriculum_version: text(b.curriculum_version, "รุ่นหลักสูตร"),
    });
    this.log("create", "cohort", id);
    return this.get("cohorts", id);
  }
  memberFields(b) {
    const noLast = b.no_last_name === true || b.no_last_name === 1;
    const precision = choice(
      b.birth_precision || "unknown",
      ["exact", "year_only", "age_reported", "unknown"],
      "รูปแบบวันเกิด",
    );
    const out = {
      prefix: text(b.prefix, "คำนำหน้า", { max: 40 }),
      first_name: text(b.first_name, "ชื่อ", { required: true, max: 100 }),
      last_name: noLast
        ? null
        : text(b.last_name, "นามสกุล", { required: true, max: 100 }),
      no_last_name: noLast ? 1 : 0,
      preferred_name: text(b.preferred_name, "ชื่อเรียก", { max: 100 }),
      sex: b.sex
        ? choice(
            b.sex,
            ["female", "male", "other", "unknown", "declined"],
            "เพศ",
          )
        : null,
      birth_precision: precision,
      birth_date: null,
      birth_year_be: null,
      reported_age: null,
      age_reported_on: null,
      village: text(b.village, "หมู่บ้าน"),
      address: text(b.address, "ที่อยู่"),
      phone: text(b.phone, "เบอร์ติดต่อ", { max: 40 }),
      contact_owner: text(b.contact_owner, "เจ้าของเบอร์ติดต่อ"),
      emergency_contact: text(b.emergency_contact, "ผู้ติดต่อฉุกเฉิน"),
      background: text(b.background, "ความสนใจและทักษะ", { max: 1500 }),
    };
    if (precision === "exact") {
      out.birth_date = date(b.birth_date, "วันเกิด");
      if (out.birth_date > bangkokDate(now()))
        fail(422, "VALIDATION_ERROR", "วันเกิดต้องไม่อยู่ในอนาคต");
    }
    if (precision === "year_only")
      out.birth_year_be = integer(
        b.birth_year_be,
        "ปีเกิด พ.ศ.",
        2300,
        new Date().getUTCFullYear() + 543,
      );
    if (precision === "age_reported") {
      out.reported_age = integer(b.reported_age, "อายุที่แจ้ง", 0, 130);
      out.age_reported_on = date(b.age_reported_on, "วันที่แจ้งอายุ");
    }
    return out;
  }
  members(q = "", cohortId = null) {
    if (cohortId) this.cohort(cohortId);
    let rows = cohortId
      ? this.all(
          "SELECT m.*,e.id enrollment_id,e.status enrollment_status,e.version enrollment_version FROM members m JOIN enrollments e ON e.member_id=m.id WHERE e.cohort_id=? ORDER BY m.fiscal_year,m.sequence_no",
          Number(cohortId),
        )
      : this.all(
          "SELECT * FROM members ORDER BY fiscal_year DESC,sequence_no DESC",
        ).filter(
          (m) =>
            this.canProject(m.first_project_id) ||
            this.all(
              "SELECT cohort_id FROM enrollments WHERE member_id=?",
              m.id,
            ).some((e) => this.canCohort(e.cohort_id)),
        );
    const query = String(q).trim().normalize("NFC").toLowerCase();
    if (query)
      rows = rows.filter((m) =>
        /^\d+$/.test(query)
          ? m.sequence_no === Number(query)
          : `${m.member_number} ${m.first_name} ${m.last_name || ""} ${m.preferred_name || ""}`
              .toLowerCase()
              .includes(query),
      );
    return {
      items: rows,
      requires_selection: rows.length > 1,
      matched_by: /^\d+$/.test(query) ? "sequence" : "text",
    };
  }
  duplicateCandidates(b) {
    const name = text(b.first_name, "ชื่อ", { required: true });
    return this.members()
      .items.filter(
        (m) =>
          m.first_name === name ||
          (b.last_name &&
            m.last_name === b.last_name &&
            (m.first_name.includes(name) || name.includes(m.first_name))),
      )
      .map((m) => ({
        id: m.id,
        member_number: m.member_number,
        first_name: m.first_name,
        last_name: m.last_name,
        village: m.village,
        birth_year_be: m.birth_year_be,
      }));
  }
  createMember(b) {
    if ("member_number" in b || "sequence_no" in b)
      fail(422, "READONLY_FIELD", "ระบบเป็นผู้ออกเลขสมาชิกอัตโนมัติ");
    let p;
    if (b.cohort_id) {
      const c = this.cohort(b.cohort_id);
      p = this.get("projects", c.project_id);
      if (b.project_id !== p.id)
        fail(422, "VALIDATION_ERROR", "ปีโครงการต้องตรงกับรุ่น");
    } else p = this.project(b.project_id);
    if (b.fiscal_year !== undefined && b.fiscal_year !== p.fiscal_year)
      fail(422, "VALIDATION_ERROR", "ปีงบไม่ตรงกับโครงการ");
    if (p.status === "closed") fail(409, "PROJECT_CLOSED", "โครงการปิดแล้ว");
    const fields = this.memberFields(b),
      candidates = this.duplicateCandidates(b);
    if (candidates.length && !b.duplicate_reason)
      fail(
        409,
        "DUPLICATE_CANDIDATE",
        "พบสมาชิกชื่อใกล้เคียง โปรดตรวจสอบก่อนสร้างคนใหม่",
        { candidates },
      );
    if (candidates.length) reason(b.duplicate_reason);
    this.db
      .prepare(
        "INSERT INTO member_counters VALUES (?,1) ON CONFLICT DO NOTHING",
      )
      .run(p.fiscal_year);
    const seq = this.one(
      "UPDATE member_counters SET next_sequence=next_sequence+1 WHERE fiscal_year=? RETURNING next_sequence-1 sequence",
      p.fiscal_year,
    ).sequence;
    const member_number = `${String(p.fiscal_year).slice(-2)}-${String(seq).padStart(3, "0")}`;
    if (this.one("SELECT 1 FROM members WHERE member_number=?", member_number))
      fail(
        409,
        "NUMBER_FORMAT_CONFLICT",
        "เลขสมาชิกชนกับปีเดิม ต้องกำหนดรูปแบบเลขใหม่ก่อน",
      );
    const id = insert(this.db, "members", {
      ...fields,
      first_project_id: p.id,
      fiscal_year: p.fiscal_year,
      sequence_no: seq,
      member_number,
      created_at: now(),
      created_by: this.user.id,
    });
    if (candidates.length)
      this.log("duplicate_review", "member", id, b.duplicate_reason, {
        candidate_ids: candidates.map((x) => x.id),
      });
    this.log("create", "member", id);
    const enrollment = b.cohort_id
      ? this.enroll(b.cohort_id, {
          member_id: id,
          effective_from: b.effective_from,
          reason: b.enrollment_reason,
        })
      : null;
    return { ...this.get("members", id), enrollment };
  }
  editMember(id, b) {
    const m = this.member(id);
    version(m, b.version);
    if (
      ["member_number", "sequence_no", "fiscal_year", "first_project_id"].some(
        (k) => k in b,
      )
    )
      fail(422, "READONLY_FIELD", "เลขสมาชิกและปีออกเลขเปลี่ยนไม่ได้");
    this.revision("member", m, b.reason);
    update(this.db, "members", m.id, {
      ...this.memberFields({ ...m, ...b }),
      status: choice(
        b.status ?? m.status,
        ["active", "inactive", "deceased"],
        "สถานะ",
      ),
      version: m.version + 1,
    });
    this.log("update", "member", id, reason(b.reason));
    return this.get("members", id);
  }
  memberDetail(id) {
    const m = this.member(id),
      enrollments = this.all(
        "SELECT e.*,c.name cohort_name,p.fiscal_year FROM enrollments e JOIN cohorts c ON c.id=e.cohort_id JOIN projects p ON p.id=c.project_id WHERE member_id=?",
        m.id,
      ).filter((e) => this.canCohort(e.cohort_id));
    const attendance = this.all(
      "SELECT a.id,a.status,a.event_at,a.recorded_at,a.source,c.title,c.cohort_id,s.scheduled_start FROM attendance a JOIN enrollments e ON e.id=a.enrollment_id JOIN sessions s ON s.id=a.session_id JOIN courses c ON c.id=s.course_id WHERE e.member_id=? ORDER BY s.scheduled_start DESC",
      m.id,
    ).filter((a) => this.canCohort(a.cohort_id));
    return { ...m, enrollments, attendance };
  }
  enroll(id, b) {
    const c = this.cohort(id),
      m = this.member(b.member_id),
      existing = this.one(
        "SELECT * FROM enrollments WHERE member_id=? AND cohort_id=?",
        m.id,
        c.id,
      );
    if (existing) return { ...existing, already_enrolled: true };
    if (m.status !== "active")
      fail(409, "MEMBER_INACTIVE", "สมาชิกไม่ได้อยู่ในสถานะใช้งาน");
    const recorded = now(),
      effective = b.effective_from
        ? instant(b.effective_from, "วันเริ่มมีสิทธิ์")
        : recorded;
    if (bangkokDate(effective) < bangkokDate(recorded)) {
      this.correct();
      reason(b.reason);
    }
    if (
      this.one(
        `SELECT 1 FROM sessions s JOIN courses co ON co.id=s.course_id WHERE co.cohort_id=? AND s.status='closed' AND s.scheduled_start>=?`,
        c.id,
        effective,
      )
    )
      fail(
        409,
        "HISTORY_LOCKED",
        "วันมีผลกระทบครั้งเรียนที่ปิดแล้ว โปรดเปิดครั้งเรียนเพื่อตรวจสอบก่อน",
      );
    const eid = insert(this.db, "enrollments", {
      member_id: m.id,
      cohort_id: c.id,
      enrolled_at: recorded,
      effective_from: effective,
    });
    insert(this.db, "enrollment_history", {
      enrollment_id: eid,
      status: "active",
      valid_from: effective,
      actor_id: this.user.id,
      reason: b.reason || null,
    });
    this.log("enroll", "enrollment", eid, b.reason);
    return this.get("enrollments", eid);
  }
  changeEnrollment(id, b) {
    const e = this.get("enrollments", id);
    this.cohort(e.cohort_id);
    version(e, b.version);
    const why = reason(b.reason);
    const status = choice(
        b.status,
        ["active", "withdrawn", "cancelled"],
        "สถานะ",
      ),
      effective = instant(b.effective_at, "วันมีผล");
    if (status === e.status) fail(409, "UNCHANGED", "สถานะนี้ถูกบันทึกแล้ว");
    const current = this.one(
      "SELECT * FROM enrollment_history WHERE enrollment_id=? AND valid_to IS NULL",
      e.id,
    );
    if (effective <= current.valid_from)
      fail(
        422,
        "INVALID_INTERVAL",
        "วันมีผลต้องหลังการเปลี่ยนสถานะครั้งล่าสุด",
      );
    if (effective < now()) this.correct();
    if (
      this.one(
        `SELECT 1 FROM sessions s JOIN courses c ON c.id=s.course_id WHERE c.cohort_id=? AND s.status='closed' AND s.scheduled_start>=?`,
        e.cohort_id,
        effective,
      )
    )
      fail(
        409,
        "HISTORY_LOCKED",
        "กระทบครั้งเรียนที่ปิดแล้ว ต้องเปิดครั้งเรียนเพื่อตรวจสอบก่อน",
      );
    if (
      status === "cancelled" &&
      this.one(
        `SELECT 1 FROM attendance WHERE enrollment_id=? AND status='present'`,
        e.id,
      )
    )
      fail(409, "NEEDS_WITHDRAWAL", "มีประวัติเข้าเรียนแล้ว ให้ใช้สถานะถอนตัว");
    if (
      status !== "active" &&
      this.one(
        `SELECT 1 FROM attendance a JOIN sessions s ON s.id=a.session_id WHERE a.enrollment_id=? AND a.status!='void' AND s.scheduled_start>=?`,
        e.id,
        effective,
      )
    )
      fail(
        409,
        "ATTENDANCE_EXISTS",
        "มีการเข้าเรียนหลังวันมีผล โปรดตรวจแก้การเข้าเรียนก่อน",
      );
    this.db
      .prepare("UPDATE enrollment_history SET valid_to=? WHERE id=?")
      .run(effective, current.id);
    insert(this.db, "enrollment_history", {
      enrollment_id: e.id,
      status,
      valid_from: effective,
      reason: why,
      actor_id: this.user.id,
    });
    update(this.db, "enrollments", e.id, { status, version: e.version + 1 });
    this.log("status", "enrollment", id, why);
    return this.get("enrollments", id);
  }
  courses(id) {
    this.cohort(id);
    return this.all(
      "SELECT c.*, (SELECT COUNT(*) FROM sessions s WHERE s.course_id=c.id) session_count FROM courses c WHERE cohort_id=? ORDER BY sequence_no",
      Number(id),
    );
  }
  courseFields(b) {
    return {
      sequence_no: integer(b.sequence_no, "ลำดับวิชา", 1, 10000),
      title: text(b.title, "ชื่อวิชา", { required: true, max: 200 }),
      domain: choice(
        b.domain,
        ["physical", "mental", "social", "wisdom"],
        "มิติสุขภาวะ",
      ),
      objectives: text(b.objectives, "วัตถุประสงค์", { max: 3000 }),
      methods: text(b.methods, "วิธีเรียนรู้", { max: 3000 }),
      materials: text(b.materials, "สิ่งที่ต้องเตรียม", { max: 2000 }),
      faculty: text(b.faculty, "คณะผู้สอน"),
      instructors: text(b.instructors, "วิทยากร", { max: 2000 }),
      review_note: text(b.review_note, "หมายเหตุ"),
      status: choice(b.status || "draft", ["draft", "ready"], "สถานะรายวิชา"),
    };
  }
  createCourse(id, b) {
    this.cohort(id);
    if (this.user.role === "staff") this.require("course.write");
    const cid = insert(this.db, "courses", {
      cohort_id: Number(id),
      ...this.courseFields(b),
    });
    this.log("create", "course", cid);
    return this.get("courses", cid);
  }
  editCourse(id, b) {
    const c = this.course(id);
    if (this.user.role === "staff") this.require("course.write");
    version(c, b.version);
    this.revision("course", c, b.reason);
    update(this.db, "courses", c.id, {
      ...this.courseFields({ ...c, ...b }),
      version: c.version + 1,
    });
    this.log("update", "course", id, reason(b.reason));
    return this.get("courses", id);
  }
  sessions(cohortId) {
    this.cohort(cohortId);
    return this.all(
      "SELECT s.*,c.title,c.domain,c.cohort_id,c.sequence_no FROM sessions s JOIN courses c ON c.id=s.course_id WHERE c.cohort_id=? ORDER BY scheduled_start",
      Number(cohortId),
    );
  }
  sessionFields(b) {
    const start = instant(b.scheduled_start, "เวลาเริ่ม"),
      end = instant(b.scheduled_end, "เวลาสิ้นสุด");
    if (end <= start)
      fail(422, "VALIDATION_ERROR", "เวลาสิ้นสุดต้องหลังเวลาเริ่ม");
    return {
      scheduled_start: start,
      scheduled_end: end,
      location: text(b.location, "สถานที่", { required: true }),
      type: choice(
        b.type || "regular",
        ["regular", "makeup"],
        "ประเภทครั้งเรียน",
      ),
    };
  }
  createSession(id, b) {
    const c = this.course(id);
    if (this.user.role === "staff") this.require("course.write");
    const fields = this.sessionFields(b);
    let makeup = null;
    if (fields.type === "makeup") {
      makeup = this.session(b.makeup_for_id).id;
      if (this.get("sessions", makeup).course_id !== c.id)
        fail(422, "INVALID_MAKEUP", "ครั้งชดเชยต้องอยู่ในวิชาเดียวกัน");
    }
    const sid = insert(this.db, "sessions", {
      course_id: c.id,
      ...fields,
      makeup_for_id: makeup,
    });
    this.log("create", "session", sid);
    return this.get("sessions", sid);
  }
  editSession(id, b) {
    const s = this.session(id);
    if (this.user.role === "staff") this.require("course.write");
    version(s, b.version);
    if (
      s.status !== "planned" ||
      this.one("SELECT 1 FROM attendance WHERE session_id=?", s.id)
    )
      fail(
        409,
        "SESSION_STARTED",
        "แก้กำหนดได้เฉพาะครั้งที่ยังไม่เปิดและไม่มีการเช็กชื่อ",
      );
    this.revision("session", s, b.reason);
    update(this.db, "sessions", s.id, {
      ...this.sessionFields({ ...s, ...b }),
      version: s.version + 1,
    });
    this.log("reschedule", "session", id, reason(b.reason));
    return this.get("sessions", id);
  }
  eligible(s) {
    if (s.status === "closed")
      return this.all(
        "SELECT e.*,m.member_number,m.first_name,m.last_name,m.village FROM session_eligibility se JOIN enrollments e ON e.id=se.enrollment_id JOIN members m ON m.id=e.member_id WHERE se.session_id=? ORDER BY m.fiscal_year,m.sequence_no",
        s.id,
      );
    return this.all(
      `SELECT e.*,m.member_number,m.first_name,m.last_name,m.village FROM enrollments e JOIN members m ON m.id=e.member_id JOIN courses c ON c.cohort_id=e.cohort_id
      WHERE c.id=? AND EXISTS(SELECT 1 FROM enrollment_history h WHERE h.enrollment_id=e.id AND h.status='active' AND h.valid_from<=? AND (h.valid_to IS NULL OR h.valid_to>?)) ORDER BY m.fiscal_year,m.sequence_no`,
      s.course_id,
      s.scheduled_start,
      s.scheduled_start,
    );
  }
  roster(id) {
    const s = this.session(id),
      records = this.all("SELECT * FROM attendance WHERE session_id=?", s.id),
      people = this.eligible(s);
    return {
      session: s,
      course: this.course(s.course_id),
      items: people.map((e) => ({
        ...e,
        attendance: records.find((a) => a.enrollment_id === e.id) || null,
      })),
      counts: {
        eligible: people.length,
        present: records.filter(
          (a) =>
            a.status === "present" &&
            people.some((e) => e.id === a.enrollment_id),
        ).length,
        unrecorded: people.filter(
          (e) =>
            !records.some(
              (a) => a.enrollment_id === e.id && a.status !== "void",
            ),
        ).length,
      },
    };
  }
  checkIn(id, b) {
    const s = this.session(id);
    if (s.status !== "open")
      fail(
        409,
        "SESSION_NOT_OPEN",
        "ครั้งเรียนนี้ไม่ได้เปิดเช็กชื่อ โปรดติดต่อผู้จัดการโครงการ",
      );
    const e = this.get("enrollments", b.enrollment_id);
    if (e.cohort_id !== this.course(s.course_id).cohort_id)
      fail(409, "MEMBER_NOT_ENROLLED", "สมาชิกไม่ได้สมัครรุ่นนี้");
    if (!this.eligible(s).some((x) => x.id === e.id))
      fail(
        409,
        "ENROLLMENT_NOT_ELIGIBLE",
        "สมาชิกยังไม่มีสิทธิ์เรียนหรือถอนตัวแล้ว ณ วันจัด",
      );
    const existing = this.one(
      "SELECT * FROM attendance WHERE enrollment_id=? AND session_id=?",
      e.id,
      s.id,
    );
    if (existing) {
      if (existing.status !== "present")
        fail(409, "NEEDS_CORRECTION", "มีสถานะเดิมแล้ว กรุณาแก้ไขพร้อมเหตุผล");
      return { ...existing, already_registered: true };
    }
    const source = choice(b.source || "live", ["live", "manual"], "วิธีบันทึก"),
      recorded = now();
    let event = recorded,
      why = null;
    if (source === "manual") {
      this.correct();
      why = reason(b.manual_reason);
      event = instant(b.event_at, "เวลาที่เข้าร่วมจริง", true);
    }
    if (
      source === "live" &&
      bangkokDate(recorded) !== bangkokDate(s.scheduled_start)
    )
      fail(
        409,
        "MANUAL_REQUIRED",
        "คนละวันกับครั้งเรียน กรุณาบันทึกย้อนหลังพร้อมเหตุผล",
      );
    this.validateEvent(s, event);
    const aid = insert(this.db, "attendance", {
      enrollment_id: e.id,
      session_id: s.id,
      status: "present",
      event_at: event,
      recorded_at: recorded,
      recorded_by: this.user.id,
      source,
      reason: why,
    });
    this.log("check_in", "attendance", aid, why);
    return { ...this.get("attendance", aid), already_registered: false };
  }
  validateEvent(s, event) {
    if (
      event &&
      (event > now() || bangkokDate(event) !== bangkokDate(s.scheduled_start))
    )
      fail(
        422,
        "INVALID_EVENT_TIME",
        "เวลาที่เข้าร่วมต้องไม่อยู่ในอนาคตและต้องตรงกับวันจัด",
      );
  }
  correctAttendance(id, b) {
    const a = this.get("attendance", id),
      s = this.session(a.session_id);
    this.correct();
    version(a, b.version);
    if (s.status === "cancelled")
      fail(409, "SESSION_CANCELLED", "ครั้งเรียนยกเลิกแล้ว");
    const status = choice(
        b.status,
        ["present", "absent", "excused", "void"],
        "สถานะ",
      ),
      why = reason(b.reason),
      event =
        status === "present" ? instant(b.event_at, "เวลาเข้าร่วม", true) : null;
    this.validateEvent(s, event);
    insert(this.db, "attendance_revisions", {
      attendance_id: a.id,
      previous_status: a.status,
      new_status: status,
      previous_event_at: a.event_at,
      new_event_at: event,
      reason: why,
      actor_id: this.user.id,
      occurred_at: now(),
    });
    update(this.db, "attendance", a.id, {
      status,
      event_at: event,
      reason: why,
      version: a.version + 1,
    });
    this.log("correct", "attendance", id, why);
    return this.get("attendance", id);
  }
  sessionAction(id, action, b) {
    const s = this.session(id);
    version(s, b.version);
    if (action === "open") {
      if (s.status !== "planned")
        fail(409, "INVALID_STATE", "เปิดได้เฉพาะครั้งที่วางแผนไว้");
      if (
        s.scheduled_start.slice(0, 10) > now().slice(0, 10) &&
        bangkokDate(s.scheduled_start) > bangkokDate(now())
      )
        fail(409, "FUTURE_SESSION", "ยังไม่ถึงวันจัดเรียน");
      update(this.db, "sessions", s.id, {
        status: "open",
        version: s.version + 1,
      });
    } else if (action === "reopen") {
      this.correct();
      if (s.status !== "closed")
        fail(409, "INVALID_STATE", "ครั้งเรียนยังไม่ได้ปิด");
      reason(b.reason);
      update(this.db, "sessions", s.id, {
        status: "open",
        closed_at: null,
        closed_by: null,
        version: s.version + 1,
      });
      this.db
        .prepare("DELETE FROM session_eligibility WHERE session_id=?")
        .run(s.id);
    } else if (action === "cancel") {
      this.correct();
      if (s.status === "cancelled") fail(409, "INVALID_STATE", "ยกเลิกแล้ว");
      reason(b.reason);
      update(this.db, "sessions", s.id, {
        status: "cancelled",
        version: s.version + 1,
      });
    } else if (action === "close") {
      if (s.status !== "open")
        fail(409, "SESSION_NOT_OPEN", "ปิดได้เฉพาะครั้งที่เปิดอยู่");
      reason(b.reason);
      const eligible = this.eligible(s),
        confirmed = b.confirmed_absences || [];
      if (!Array.isArray(confirmed) || confirmed.length > 10000)
        fail(422, "VALIDATION_ERROR", "รายการตรวจชื่อไม่ถูกต้อง");
      for (const item of confirmed) {
        integer(item.enrollment_id, "ผู้สมัคร");
        choice(item.status, ["absent", "excused"], "สถานะ");
        if (!eligible.some((e) => e.id === item.enrollment_id))
          fail(
            409,
            "ROSTER_CHANGED",
            "รายชื่อผู้มีสิทธิ์เปลี่ยน กรุณาตรวจสอบอีกครั้ง",
          );
        const existing = this.one(
          "SELECT * FROM attendance WHERE session_id=? AND enrollment_id=?",
          s.id,
          item.enrollment_id,
        );
        if (existing)
          fail(
            409,
            "ATTENDANCE_CONFLICT",
            "มีการบันทึกคนนี้แล้ว กรุณาโหลดรายชื่อล่าสุดก่อนปิด",
          );
        insert(this.db, "attendance", {
          session_id: s.id,
          enrollment_id: item.enrollment_id,
          status: item.status,
          event_at: null,
          recorded_at: now(),
          recorded_by: this.user.id,
          source: "manual",
          reason: b.reason,
        });
      }
      for (const e of eligible)
        this.db
          .prepare("INSERT OR IGNORE INTO session_eligibility VALUES (?,?,?)")
          .run(s.id, e.id, s.scheduled_start);
      update(this.db, "sessions", s.id, {
        status: "closed",
        closed_at: now(),
        closed_by: this.user.id,
        version: s.version + 1,
      });
    } else fail(404, "NOT_FOUND", "ไม่พบการดำเนินการ");
    this.log(action, "session", id, b.reason);
    return this.get("sessions", id);
  }
  addSubactivity(id, b) {
    const s = this.session(id);
    if (this.user.role === "staff") this.require("course.write");
    const aid = insert(this.db, "subactivities", {
      session_id: s.id,
      title: text(b.title, "ชื่อกิจกรรม", { required: true }),
      description: text(b.description, "รายละเอียด", { max: 2000 }),
      lead_name: text(b.lead_name, "ผู้รับผิดชอบ"),
    });
    this.log("create", "subactivity", aid);
    return this.get("subactivities", aid);
  }
  expenseScope(b) {
    const p = this.project(b.project_id),
      scope = choice(
        b.scope,
        ["central", "course", "subactivity"],
        "ตำแหน่งค่าใช้จ่าย",
      );
    let course = null,
      activity = null;
    if (scope === "central" && (b.course_id || b.subactivity_id))
      fail(422, "INVALID_EXPENSE_SCOPE", "ส่วนกลางต้องไม่ผูกรายวิชา");
    if (scope === "course") {
      course = this.course(b.course_id);
      if (b.subactivity_id)
        fail(422, "INVALID_EXPENSE_SCOPE", "รายการวิชาต้องไม่ผูกกิจกรรมย่อย");
    }
    if (scope === "subactivity") {
      activity = this.get("subactivities", b.subactivity_id);
      course = this.course(this.session(activity.session_id).course_id);
      if (b.course_id && b.course_id !== course.id)
        fail(422, "INVALID_EXPENSE_SCOPE", "วิชาไม่ตรงกับกิจกรรม");
    }
    if (course && this.cohort(course.cohort_id).project_id !== p.id)
      fail(422, "INVALID_EXPENSE_SCOPE", "กิจกรรมหรือวิชาอยู่คนละโครงการ");
    return {
      project_id: p.id,
      scope,
      course_id: course?.id ?? null,
      subactivity_id: activity?.id ?? null,
    };
  }
  allocate(b) {
    this.manager();
    const fields = this.expenseScope(b),
      amount = satang(b.amount_satang),
      why = reason(b.reason),
      p = this.project(fields.project_id);
    const existing = this.one(
      "SELECT * FROM allocations WHERE project_id=? AND scope=? AND course_id IS ? AND subactivity_id IS ?",
      fields.project_id,
      fields.scope,
      fields.course_id,
      fields.subactivity_id,
    );
    if (existing) version(existing, b.version);
    if (fields.scope === "subactivity") {
      const parent = this.one(
        `SELECT * FROM allocations WHERE course_id=? AND scope='course'`,
        fields.course_id,
      );
      if (!parent) fail(409, "PARENT_REQUIRED", "ต้องจัดสรรงบรายวิชาก่อน");
      const siblings = this.one(
        `SELECT COALESCE(SUM(amount_satang),0) total FROM allocations WHERE course_id=? AND scope='subactivity' AND id!=?`,
        fields.course_id,
        existing?.id ?? 0,
      ).total;
      if (siblings + amount > parent.amount_satang)
        fail(409, "ALLOCATION_EXCEEDED", "งบย่อยรวมเกินวงเงินวิชา");
    } else {
      if (p.budget_satang === null)
        fail(409, "BUDGET_NOT_CONFIGURED", "ยังไม่กำหนดวงเงินโครงการ");
      const total = this.one(
        `SELECT COALESCE(SUM(amount_satang),0) total FROM allocations WHERE project_id=? AND scope!='subactivity' AND id!=?`,
        p.id,
        existing?.id ?? 0,
      ).total;
      if (total + amount > p.budget_satang)
        fail(409, "ALLOCATION_EXCEEDED", "จัดสรรรวมเกินวงเงินโครงการ");
      if (
        fields.scope === "course" &&
        this.one(
          `SELECT COALESCE(SUM(amount_satang),0) total FROM allocations WHERE course_id=? AND scope='subactivity'`,
          fields.course_id,
        ).total > amount
      )
        fail(
          409,
          "ALLOCATION_EXCEEDED",
          "วงเงินวิชาต่ำกว่างบย่อยที่จัดสรรแล้ว",
        );
    }
    let id = existing?.id;
    if (existing)
      update(this.db, "allocations", id, {
        amount_satang: amount,
        version: existing.version + 1,
      });
    else
      id = insert(this.db, "allocations", { ...fields, amount_satang: amount });
    this.log("allocate", "allocation", id, why, {
      previous_amount: existing?.amount_satang ?? null,
    });
    return this.get("allocations", id);
  }
  createExpense(b) {
    this.manager();
    const fields = this.expenseScope(b),
      amount = satang(b.amount_satang);
    if (amount === 0)
      fail(422, "VALIDATION_ERROR", "ค่าใช้จ่ายต้องมากกว่าศูนย์");
    const id = insert(this.db, "expenses", {
      ...fields,
      category: text(b.category, "หมวดรายจ่าย", { required: true, max: 100 }),
      spent_on: date(b.spent_on, "วันที่ใช้จ่าย"),
      description: text(b.description, "รายละเอียด", { required: true }),
      amount_satang: amount,
      evidence_ref: text(b.evidence_ref, "เลขอ้างอิงหลักฐาน"),
      recorded_by: this.user.id,
    });
    this.log("create", "expense", id);
    return this.get("expenses", id);
  }
  expenseAction(id, action, b) {
    this.manager();
    const e = this.get("expenses", id),
      p = this.project(e.project_id);
    if (action === "post" && e.status === "posted")
      return { ...e, already_posted: true };
    version(e, b.version);
    if (action === "post") {
      if (e.status !== "draft")
        fail(409, "INVALID_STATE", "ยืนยันได้เฉพาะร่าง");
      if (p.budget_satang === null)
        fail(409, "BUDGET_NOT_CONFIGURED", "กำหนดวงเงินก่อนยืนยันค่าใช้จ่าย");
      const total = this.one(
        `SELECT COALESCE(SUM(amount_satang),0) total FROM expenses WHERE project_id=? AND status='posted'`,
        p.id,
      ).total;
      const allocation = e.course_id
        ? this.one(
            `SELECT amount_satang FROM allocations WHERE course_id=? AND scope='course'`,
            e.course_id,
          )
        : null;
      const courseSpent = e.course_id
        ? this.one(
            `SELECT COALESCE(SUM(amount_satang),0) total FROM expenses WHERE course_id=? AND status='posted'`,
            e.course_id,
          ).total
        : 0;
      if (
        total + e.amount_satang > p.budget_satang ||
        (allocation && courseSpent + e.amount_satang > allocation.amount_satang)
      ) {
        if (p.overspend_policy === "block")
          fail(
            409,
            "BUDGET_EXCEEDED",
            "ยอดใช้จ่ายเกินวงเงิน กรุณาปรับงบหรือนโยบายก่อน",
          );
        reason(b.reason);
      }
      update(this.db, "expenses", e.id, {
        status: "posted",
        posted_at: now(),
        posted_by: this.user.id,
        version: e.version + 1,
      });
    } else if (action === "void") {
      if (e.status === "void") fail(409, "INVALID_STATE", "ยกเลิกแล้ว");
      update(this.db, "expenses", e.id, {
        status: "void",
        void_reason: reason(b.reason),
        version: e.version + 1,
      });
    } else fail(404, "NOT_FOUND", "ไม่พบการดำเนินการ");
    this.log(action, "expense", id, b.reason);
    return this.get("expenses", id);
  }
  budget(id) {
    this.manager();
    const p = this.project(id),
      expenses = this.all(
        "SELECT e.*,c.title course_title,a.title activity_title FROM expenses e LEFT JOIN courses c ON c.id=e.course_id LEFT JOIN subactivities a ON a.id=e.subactivity_id WHERE e.project_id=? ORDER BY e.spent_on DESC,e.id DESC",
        p.id,
      ),
      allocations = this.all(
        "SELECT a.*,c.title course_title,s.title activity_title FROM allocations a LEFT JOIN courses c ON c.id=a.course_id LEFT JOIN subactivities s ON s.id=a.subactivity_id WHERE a.project_id=?",
        p.id,
      );
    const spent = expenses
        .filter((e) => e.status === "posted")
        .reduce((a, e) => a + e.amount_satang, 0),
      allocated = allocations
        .filter((a) => a.scope !== "subactivity")
        .reduce((a, e) => a + e.amount_satang, 0);
    return {
      project: p,
      expenses,
      allocations,
      spent_satang: spent,
      allocated_satang: allocated,
      remaining_satang:
        p.budget_satang === null ? null : p.budget_satang - spent,
      unallocated_satang:
        p.budget_satang === null ? null : p.budget_satang - allocated,
    };
  }
  policy(b) {
    this.admin();
    const start = date(b.valid_from, "วันเริ่มใช้"),
      end = date(b.valid_to, "วันสิ้นสุด", true);
    if (end && end < start)
      fail(422, "VALIDATION_ERROR", "ช่วงเวลานโยบายไม่ถูกต้อง");
    const id = insert(this.db, "privacy_policies", {
      version: text(b.version, "รุ่นนโยบาย", { required: true, max: 100 }),
      purpose: text(b.purpose, "วัตถุประสงค์", { required: true }),
      basis_type: choice(b.basis_type, ["consent", "other"], "ฐานการเก็บ"),
      authority_reference: text(
        b.authority_reference,
        "เอกสารอนุมัติ/ฐานการเก็บ",
        { required: true },
      ),
      retention_rule: text(b.retention_rule, "ระยะเก็บและการทำลาย", {
        required: true,
      }),
      contact: text(b.contact, "ผู้ติดต่อ", { required: true }),
      approved_by: text(b.approved_by, "ผู้อนุมัติ", { required: true }),
      valid_from: start,
      valid_to: end,
      created_by: this.user.id,
    });
    this.log("create", "privacy_policy", id);
    return this.get("privacy_policies", id);
  }
  activeBasis(memberId, policyId, at = bangkokDate(now())) {
    const policy = this.get("privacy_policies", policyId),
      today = bangkokDate(now());
    if (
      policy.valid_from > at ||
      (policy.valid_to && policy.valid_to < at) ||
      policy.valid_from > today ||
      (policy.valid_to && policy.valid_to < today)
    )
      fail(
        403,
        "BASIS_NOT_CONFIGURED",
        "ฐานการเก็บข้อมูลยังไม่เริ่มใช้หรือหมดอายุ",
      );
    if (policy.basis_type === "consent") {
      const consent = this.one(
        "SELECT * FROM consents WHERE member_id=? AND policy_id=? ORDER BY id DESC LIMIT 1",
        memberId,
        policyId,
      );
      if (
        !consent ||
        consent.status !== "active" ||
        bangkokDate(consent.given_at) > at
      )
        fail(
          403,
          "CONSENT_SCOPE_INACTIVE",
          "ไม่มีความยินยอมที่ยังใช้ได้ในขอบเขตนี้",
        );
    }
    return policy;
  }
  addConsent(id, b) {
    this.require("health.write");
    const m = this.member(id),
      p = this.get("privacy_policies", b.policy_id);
    if (b.representative_name && !b.authority_basis)
      fail(422, "AUTHORITY_REQUIRED", "ต้องระบุฐานอำนาจของผู้ให้ความยินยอมแทน");
    const given = instant(b.given_at, "วันที่ให้ความยินยอม");
    if (given > now())
      fail(422, "VALIDATION_ERROR", "วันให้ความยินยอมต้องไม่อยู่ในอนาคต");
    const cid = insert(this.db, "consents", {
      member_id: m.id,
      policy_id: p.id,
      status: "active",
      capture_method: text(b.capture_method, "วิธีเก็บ", { required: true }),
      evidence_ref: text(b.evidence_ref, "อ้างอิงหลักฐาน", { required: true }),
      representative_name: text(b.representative_name, "ผู้แทน"),
      authority_basis: text(b.authority_basis, "ฐานอำนาจผู้แทน"),
      given_at: given,
      collected_by: this.user.id,
    });
    this.log("record", "consent", cid);
    return this.get("consents", cid);
  }
  withdrawConsent(id, b) {
    this.require("health.write");
    const c = this.get("consents", id);
    this.member(c.member_id);
    const why = reason(b.reason);
    // Withdrawal applies to this member/policy scope, including duplicate evidence records.
    this.db
      .prepare(
        "UPDATE consents SET status='withdrawn',withdrawn_at=? WHERE member_id=? AND policy_id=? AND status='active'",
      )
      .run(now(), c.member_id, c.policy_id);
    insert(this.db, "data_requests", {
      member_id: c.member_id,
      request_type: "withdraw",
      reason: why,
      created_at: now(),
      actor_id: this.user.id,
    });
    this.log("withdraw", "consent", c.id, why);
    return { withdrawn: true, review_required: true };
  }
  health(id) {
    this.require("health.read");
    const m = this.member(id);
    if (!this.config.healthKey)
      fail(
        409,
        "BASIS_NOT_CONFIGURED",
        "ยังไม่ได้ตั้งค่ากุญแจเข้ารหัสข้อมูลสุขภาพ",
      );
    const rows = this.all(
      "SELECT * FROM health_snapshots WHERE member_id=? ORDER BY recorded_on DESC,id DESC",
      m.id,
    );
    const items = rows.map((r) => {
      try {
        this.activeBasis(m.id, r.policy_id);
        const { encrypted_payload, ...safe } = r;
        return {
          ...safe,
          ...decrypt(
            encrypted_payload,
            this.config.healthKey,
            `member:${m.id}`,
          ),
        };
      } catch (e) {
        if (e.status === 403)
          return { id: r.id, recorded_on: r.recorded_on, restricted: true };
        throw e;
      }
    });
    this.log("read", "health", m.id);
    return { items, assessment_status: "not_configured" };
  }
  addHealth(id, b) {
    this.require("health.write");
    const m = this.member(id);
    if (!this.config.healthKey)
      fail(
        409,
        "BASIS_NOT_CONFIGURED",
        "ยังไม่ได้ตั้งค่ากุญแจเข้ารหัสข้อมูลสุขภาพ",
      );
    const on = date(b.recorded_on, "วันที่ได้รับข้อมูล");
    if (on > bangkokDate(now()))
      fail(422, "VALIDATION_ERROR", "วันที่ได้รับข้อมูลต้องไม่อยู่ในอนาคต");
    this.activeBasis(m.id, b.policy_id, on);
    const source = choice(
      b.source_type,
      ["self", "family", "health_professional", "document", "other"],
      "แหล่งข้อมูล",
    );
    if (!Array.isArray(b.topics))
      fail(422, "VALIDATION_ERROR", "ระบุรายการหัวข้อสุขภาพ");
    const topics = healthTopics.map((topic) => {
      const entries = b.topics.filter((x) => x.topic === topic);
      if (entries.length > 1) fail(422, "VALIDATION_ERROR", "หัวข้อสุขภาพซ้ำ");
      const item = entries[0] || { response_state: "not_asked", detail: null };
      const state = choice(
          item.response_state,
          healthStates,
          "สถานะข้อมูลสุขภาพ",
        ),
        detail = text(item.detail, "รายละเอียด", {
          required: state === "yes",
          max: 2500,
        });
      if (state !== "yes" && detail)
        fail(
          422,
          "VALIDATION_ERROR",
          "ระบุรายละเอียดได้เมื่อเลือกว่ามีเท่านั้น",
        );
      return { topic, response_state: state, detail };
    });
    if (b.topics.some((x) => !healthTopics.includes(x.topic)))
      fail(422, "VALIDATION_ERROR", "หัวข้อสุขภาพไม่ถูกต้อง");
    const hid = insert(this.db, "health_snapshots", {
      member_id: m.id,
      policy_id: b.policy_id,
      recorded_on: on,
      source_type: source,
      verification_status: "reported",
      encrypted_payload: encrypt(
        { topics, source_note: text(b.source_note, "หมายเหตุแหล่งข้อมูล") },
        this.config.healthKey,
        `member:${m.id}`,
      ),
      entered_by: this.user.id,
      created_at: now(),
    });
    this.log("create", "health", hid);
    return { id: hid, recorded_on: on };
  }
  readBatch(encoded) {
    let requests;
    try { requests = JSON.parse(encoded); } catch { fail(422,'INVALID_BATCH','รายการอ่านข้อมูลไม่ถูกต้อง'); }
    if (!Array.isArray(requests) || !requests.length || requests.length > 20)
      fail(422,'INVALID_BATCH','อ่านข้อมูลได้ครั้งละ 1–20 รายการ');
    for (const r of requests) {
      if (!r || typeof r.path !== 'string' || !/^\/[a-z0-9/-]+$/.test(r.path) || r.path==='/read-batch' || r.method && r.method!=='GET' || !r.query || typeof r.query!=='object' || Array.isArray(r.query))
        fail(422,'INVALID_BATCH','รองรับเฉพาะการอ่านข้อมูล ไม่รองรับคำขอซ้อน');
    }
    return requests.map(r => this.dispatch('GET',r.path,{},r.query));
  }
  overviewView(query) {
    const cohort = this.cohort(query.cohort_id);
    if (query.project_id && Number(query.project_id)!==cohort.project_id) fail(422,'FILTER_MISMATCH','รุ่นไม่อยู่ในโครงการที่เลือก');
    const sessions = this.sessions(cohort.id), courses = this.courses(cohort.id);
    const current = sessions.find(s=>s.status==='open') || sessions.find(s=>s.status==='planned');
    return {report:this.report({project_id:cohort.project_id,cohort_id:cohort.id}),sessions,courses,
      roster:current?.status==='open' ? this.roster(current.id) : null};
  }
  checkinView(query) {
    const sessions = this.sessions(query.cohort_id);
    const selected = sessions.find(s=>s.id===Number(query.session_id)) || sessions.find(s=>s.status==='open') || sessions[0];
    return {sessions, roster:selected ? this.roster(selected.id) : null};
  }
  exportActivity(filters, format) {
    choice(format, ['document', 'csv'], 'รูปแบบเอกสาร');
    const report = activityRoster(this, filters);
    this.log('export', 'activity_roster', null, null, {
      ...report.filters, document_id:report.document_id, format,
      sessions:report.activities.length, rows:report.total_rows,
    });
    return format === 'csv' ? {csv:activityCsv(report)} : {data:report};
  }
  report(filters) {
    const p = filters.project_id ? Number(filters.project_id) : null,
      c = filters.cohort_id ? Number(filters.cohort_id) : null,
      area = filters.area_id ? Number(filters.area_id) : null;
    if (c) this.cohort(c);
    if (p && !this.metadata().projects.some((x) => x.id === p))
      fail(403, "OUT_OF_SCOPE", "โครงการอยู่นอกสิทธิ์");
    const from = filters.from ? date(filters.from, "ตั้งแต่วันที่") : null,
      to = filters.to ? date(filters.to, "ถึงวันที่") : null,
      reference = filters.reference_date
        ? date(filters.reference_date, "วันอ้างอิง")
        : bangkokDate(now());
    if (from && to && to < from)
      fail(422, "VALIDATION_ERROR", "ช่วงวันที่ไม่ถูกต้อง");
    const cohortIds = this.metadata()
      .cohorts.filter(
        (x) =>
          (!p || x.project_id === p) &&
          (!c || x.id === c) &&
          (!area || x.area_id === area),
      )
      .map((x) => x.id);
    const courses = this.all(
      "SELECT * FROM courses ORDER BY sequence_no",
    ).filter((x) => cohortIds.includes(x.cohort_id));
    const sessions = this.all(
      "SELECT s.*,c.cohort_id,c.title FROM sessions s JOIN courses c ON c.id=s.course_id ORDER BY scheduled_start",
    ).filter(
      (s) =>
        cohortIds.includes(s.cohort_id) &&
        ["open", "closed"].includes(s.status) &&
        s.scheduled_start <= now() &&
        (!from || bangkokDate(s.scheduled_start) >= from) &&
        (!to || bangkokDate(s.scheduled_start) <= to),
    );
    const allEnrollments = this.all(
      "SELECT e.*,m.member_number,m.first_name,m.last_name FROM enrollments e JOIN members m ON m.id=e.member_id",
    ).filter((e) => cohortIds.includes(e.cohort_id));
    const referenceInstant = new Date(
      `${reference}T23:59:59.999+07:00`,
    ).toISOString();
    const active = allEnrollments.filter((e) =>
      this.one(
        `SELECT 1 FROM enrollment_history WHERE enrollment_id=? AND status='active' AND valid_from<=? AND (valid_to IS NULL OR valid_to>?)`,
        e.id,
        referenceInstant,
        referenceInstant,
      ),
    );
    const allAttendance = this.all(
      "SELECT a.*,e.member_id FROM attendance a JOIN enrollments e ON e.id=a.enrollment_id",
    ).filter((a) => sessions.some((s) => s.id === a.session_id));
    const eligibleBySession = new Map(
      sessions.map((s) => [s.id, this.eligible(s).map((e) => e.id)]),
    );
    const attendance = allAttendance.filter((a) =>
      eligibleBySession.get(a.session_id)?.includes(a.enrollment_id),
    );
    const present = attendance.filter((a) => a.status === "present");
    const eligibleCount = [...eligibleBySession.values()].reduce(
      (a, e) => a + e.length,
      0,
    );
    const members = [
      ...new Map(allEnrollments.map((e) => [e.member_id, e])).values(),
    ].map((m) => ({
      member_id: m.member_id,
      member_number: m.member_number,
      first_name: m.first_name,
      last_name: m.last_name,
      cells: sessions.map((s) => {
        const e = allEnrollments.find(
          (e) => e.member_id === m.member_id && e.cohort_id === s.cohort_id,
        );
        if (!e || !eligibleBySession.get(s.id).includes(e.id))
          return "not_eligible";
        return (
          attendance.find(
            (a) =>
              a.enrollment_id === e.id &&
              a.session_id === s.id &&
              a.status !== "void",
          )?.status || "unrecorded"
        );
      }),
      attended_courses: new Set(
        present
          .filter((a) => a.member_id === m.member_id)
          .map((a) => sessions.find((s) => s.id === a.session_id).course_id),
      ).size,
      required_courses: courses.filter((co) =>
        allEnrollments.some(
          (e) => e.member_id === m.member_id && e.cohort_id === co.cohort_id,
        ),
      ).length,
    }));
    let spending = null;
    if (this.user.role !== "staff") {
      const projectIds = this.metadata()
        .projects.filter((x) => !p || p === x.id)
        .map((x) => x.id);
      const selectedCourses = courses.map((x) => x.id);
      spending = this.all(`SELECT * FROM expenses WHERE status='posted'`)
        .filter(
          (e) =>
            projectIds.includes(e.project_id) &&
            (!(c || area) || selectedCourses.includes(e.course_id)) &&
            (!from || e.spent_on >= from) &&
            (!to || e.spent_on <= to),
        )
        .reduce((a, e) => a + e.amount_satang, 0);
    }
    return {
      filters: {
        project_id: p,
        cohort_id: c,
        area_id: area,
        from,
        to,
        reference_date: reference,
      },
      generated_at: now(),
      timezone: "Asia/Bangkok",
      members,
      sessions,
      summary: {
        members: new Set(active.map((e) => e.member_id)).size,
        participants: new Set(present.map((a) => a.member_id)).size,
        attendances: present.length,
        eligible: eligibleCount,
        recorded: attendance.filter((a) => a.status !== "void").length,
        unrecorded:
          eligibleCount - attendance.filter((a) => a.status !== "void").length,
        absent: attendance.filter((a) => a.status === "absent").length,
        excused: attendance.filter((a) => a.status === "excused").length,
        spent_satang: spending,
        courses: courses.length,
        sessions: sessions.length,
      },
      definitions: {
        members: "สมาชิกไม่ซ้ำที่มีสิทธิ์ ณ วันอ้างอิง",
        attendance:
          "มาเรียน / จำนวนสิทธิ์เข้าเรียน ของครั้งที่ถึงกำหนดและไม่ยกเลิก",
        completion: "ยังไม่กำหนดเกณฑ์จบหลักสูตร",
        expenses:
          c || area
            ? "เฉพาะรายวิชาในรุ่น/พื้นที่ที่เลือก ไม่รวมส่วนกลาง"
            : "รายการยืนยันแล้วในขอบเขตและช่วงวันที่เดียวกัน",
      },
    };
  }
  users() {
    this.admin();
    return this.all(
      "SELECT id,username,display_name,role,permissions,active FROM users",
    ).map((u) => ({
      ...u,
      permissions: JSON.parse(u.permissions),
      assignments: this.all(
        "SELECT project_id,cohort_id FROM assignments WHERE user_id=?",
        u.id,
      ),
    }));
  }
  createUser(b) {
    this.admin();
    const password = text(b.password, "รหัสผ่าน", { required: true, max: 200 });
    if (password.length < 12)
      fail(422, "WEAK_PASSWORD", "รหัสผ่านต้องอย่างน้อย 12 ตัวอักษร");
    const perms = b.permissions || [];
    if (!Array.isArray(perms) || perms.some((x) => !permissions.includes(x)))
      fail(422, "VALIDATION_ERROR", "สิทธิ์ไม่ถูกต้อง");
    const id = insert(this.db, "users", {
      username: text(b.username, "ชื่อบัญชี", { required: true, max: 100 }),
      display_name: text(b.display_name, "ชื่อเจ้าหน้าที่", {
        required: true,
        max: 100,
      }),
      role: choice(b.role, ["admin", "manager", "staff"], "บทบาท"),
      permissions: JSON.stringify(perms),
      password_hash: hashPassword(password),
      created_at: now(),
    });
    if (!Array.isArray(b.assignments || []))
      fail(422, "VALIDATION_ERROR", "ขอบเขตสิทธิ์ไม่ถูกต้อง");
    for (const a of b.assignments || []) {
      if (Boolean(a.project_id) === Boolean(a.cohort_id))
        fail(
          422,
          "VALIDATION_ERROR",
          "เลือกขอบเขตโครงการหรือรุ่นอย่างใดอย่างหนึ่ง",
        );
      if (a.project_id) this.get("projects", a.project_id);
      if (a.cohort_id) this.get("cohorts", a.cohort_id);
      insert(this.db, "assignments", {
        user_id: id,
        project_id: a.project_id || null,
        cohort_id: a.cohort_id || null,
      });
    }
    this.log("create", "user", id);
    return { id };
  }
  disableUser(id, b) {
    this.admin();
    const u = this.get("users", id);
    if (u.id === this.user.id)
      fail(409, "SELF_DISABLE", "ไม่สามารถระงับบัญชีที่กำลังใช้งาน");
    update(this.db, "users", u.id, { active: 0 });
    this.db.prepare("DELETE FROM auth_sessions WHERE user_id=?").run(u.id);
    this.log("disable", "user", id, reason(b.reason));
    return { disabled: true };
  }
  dispatch(method, path, b, query) {
    const routes = [
      ["GET", /^\/me$/, () => this.metadata()],
      ["GET", /^\/projects$/, () => this.metadata().projects],
      ["POST", /^\/projects$/, () => this.createProject(b)],
      ["PATCH", /^\/projects\/(\d+)$/, (id) => this.editProject(id, b)],
      ["GET", /^\/areas$/, () => this.metadata().areas],
      ["POST", /^\/areas$/, () => this.createArea(b)],
      ["GET", /^\/cohorts$/, () => this.metadata().cohorts],
      ["POST", /^\/cohorts$/, () => this.createCohort(b)],
      ["GET", /^\/members$/, () => this.members(query.q, query.cohort_id)],
      [
        "POST",
        /^\/members\/duplicate-check$/,
        () => ({ candidates: this.duplicateCandidates(b) }),
      ],
      ["POST", /^\/members$/, () => this.createMember(b)],
      ["GET", /^\/members\/(\d+)$/, (id) => this.memberDetail(id)],
      ["PATCH", /^\/members\/(\d+)$/, (id) => this.editMember(id, b)],
      ["POST", /^\/cohorts\/(\d+)\/enrollments$/, (id) => this.enroll(id, b)],
      ["PATCH", /^\/enrollments\/(\d+)$/, (id) => this.changeEnrollment(id, b)],
      ["GET", /^\/cohorts\/(\d+)\/courses$/, (id) => this.courses(id)],
      ["POST", /^\/cohorts\/(\d+)\/courses$/, (id) => this.createCourse(id, b)],
      ["PATCH", /^\/courses\/(\d+)$/, (id) => this.editCourse(id, b)],
      ["GET", /^\/sessions$/, () => this.sessions(query.cohort_id)],
      [
        "POST",
        /^\/courses\/(\d+)\/sessions$/,
        (id) => this.createSession(id, b),
      ],
      ["PATCH", /^\/sessions\/(\d+)$/, (id) => this.editSession(id, b)],
      ["GET", /^\/sessions\/(\d+)\/roster$/, (id) => this.roster(id)],
      ["POST", /^\/sessions\/(\d+)\/check-ins$/, (id) => this.checkIn(id, b)],
      ["PATCH", /^\/attendance\/(\d+)$/, (id) => this.correctAttendance(id, b)],
      [
        "POST",
        /^\/sessions\/(\d+)\/(open|close|reopen|cancel)$/,
        (id, action) => this.sessionAction(id, action, b),
      ],
      [
        "GET",
        /^\/sessions\/(\d+)\/subactivities$/,
        (id) => {
          this.session(id);
          return this.all(
            "SELECT * FROM subactivities WHERE session_id=?",
            Number(id),
          );
        },
      ],
      [
        "POST",
        /^\/sessions\/(\d+)\/subactivities$/,
        (id) => this.addSubactivity(id, b),
      ],
      ["GET", /^\/budget$/, () => this.budget(query.project_id)],
      ["POST", /^\/budget-allocations$/, () => this.allocate(b)],
      ["POST", /^\/expenses$/, () => this.createExpense(b)],
      [
        "POST",
        /^\/expenses\/(\d+)\/(post|void)$/,
        (id, action) => this.expenseAction(id, action, b),
      ],
      [
        "GET",
        /^\/privacy-policies$/,
        () => {
          if (!this.has("health.read") && !this.has("health.write"))
            this.admin();
          return this.all("SELECT * FROM privacy_policies ORDER BY id DESC");
        },
      ],
      ["POST", /^\/privacy-policies$/, () => this.policy(b)],
      [
        "GET",
        /^\/members\/(\d+)\/consents$/,
        (id) => {
          this.require("health.read");
          this.member(id);
          return this.all(
            "SELECT * FROM consents WHERE member_id=? ORDER BY id DESC",
            Number(id),
          );
        },
      ],
      ["POST", /^\/members\/(\d+)\/consents$/, (id) => this.addConsent(id, b)],
      [
        "POST",
        /^\/consents\/(\d+)\/withdraw$/,
        (id) => this.withdrawConsent(id, b),
      ],
      ["GET", /^\/members\/(\d+)\/health-snapshots$/, (id) => this.health(id)],
      [
        "POST",
        /^\/members\/(\d+)\/health-snapshots$/,
        (id) => this.addHealth(id, b),
      ],
      [
        "POST",
        /^\/members\/(\d+)\/health-export$/,
        (id) => {
          this.require("health.export");
          reason(b.reason);
          const data = this.health(id);
          this.log("export", "health", id, b.reason);
          return data;
        },
      ],
      [
        "GET",
        /^\/assessment-definitions$/,
        () => {
          this.require("health.read");
          return { items: [], status: "not_configured" };
        },
      ],
      [
        "GET",
        /^\/reports\/(summary|attendance-matrix)$/,
        () => this.report(query),
      ],
      ["GET", /^\/read-batch$/, () => this.readBatch(query.requests)],
      ["GET", /^\/views\/overview$/, () => this.overviewView(query)],
      ["GET", /^\/views\/checkin$/, () => this.checkinView(query)],
      ["GET", /^\/users$/, () => this.users()],
      ["GET", /^\/reports\/activity-options$/, () => activityOptions(this, query)],
      ["POST", /^\/users$/, () => this.createUser(b)],
      ["POST", /^\/users\/(\d+)\/disable$/, (id) => this.disableUser(id, b)],
      [
        "GET",
        /^\/audit-events$/,
        () => {
          this.admin();
          return this.all(
            "SELECT a.*,u.display_name actor_name FROM audit_events a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT 300",
          );
        },
      ],
      [
        "GET",
        /^\/data-requests$/,
        () => {
          this.admin();
          return this.all("SELECT * FROM data_requests ORDER BY id DESC");
        },
      ],
    ];
    for (const [verb, re, handler] of routes) {
      const match = path.match(re);
      if (method === verb && match) return handler(...match.slice(1));
    }
    fail(404, "NOT_FOUND", "ไม่พบรายการที่ร้องขอ");
  }
}

export function csvReport(report) {
  const cell = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[\s]*[=+@\-\t\r\n]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const names = {
    present: "มาเรียน",
    absent: "ขาด",
    excused: "ลา",
    unrecorded: "ยังไม่บันทึก",
    not_eligible: "ไม่มีสิทธิ์ครั้งนี้",
  };
  const rows = [
    [
      "รายงานการเข้าเรียน",
      "เวลารายงาน",
      report.generated_at,
      "เขตเวลา",
      report.timezone,
    ],
    ["ตัวกรอง", JSON.stringify(report.filters)],
    ["นิยาม", report.definitions.attendance],
    [
      "เลขสมาชิก",
      "ชื่อ",
      "นามสกุล",
      ...report.sessions.map(
        (s) => `${s.title} (${bangkokDate(s.scheduled_start)})`,
      ),
      "วิชาที่มาเรียน",
      "วิชาทั้งหมด",
    ],
    ...report.members.map((m) => [
      "'" + m.member_number,
      m.first_name,
      m.last_name,
      ...m.cells.map((c) => names[c]),
      m.attended_courses,
      m.required_courses,
    ]),
  ];
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}
