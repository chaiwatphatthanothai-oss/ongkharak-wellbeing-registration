import { activityDocumentMarkup } from "./activity-documents.js";
const $ = (s, root = document) => root.querySelector(s);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  users:
    '<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m2 5a5 5 0 0 1 3 5"/>',
  book: '<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1v15"/>',
  heart:
    '<path d="M20 5c-3-3-6-1-8 1-2-2-5-4-8-1-5 5 2 10 8 15 6-5 13-10 8-15Z"/>',
  budget:
    '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M7 14h3m6 0h2"/>',
  chart: '<path d="M4 3v17h17M8 16v-4m5 4V8m5 8V5"/>',
  settings:
    '<path d="m9 3-1 3-3 1 1 4-1 3 3 2 1 4h5l1-4 3-2-1-3 1-4-3-1-1-3Z"/><circle cx="11.5" cy="11.5" r="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  logout: '<path d="M10 4H4v16h6m5-12 4 4-4 4M9 12h11"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  print: '<path d="M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6Z"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 5v2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  leaf: '<path d="M20 3C6 2 2 8 5 15s15 8 15-12ZM5 20 16 8"/>',
  spark: '<path d="m12 3 2 6 7 3-7 2-2 7-2-7-7-2 7-3Z"/>',
  edit: '<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14v6Z"/>',
};
const icon = (name) =>
  `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${icons[name] || icons.book}</svg>`;
const nav = [
  ["overview", "grid", "ภาพรวมโครงการ"],
  ["checkin", "check", "เช็กชื่อเข้าเรียน"],
  ["members", "users", "ทะเบียนสมาชิก"],
  ["courses", "book", "รายวิชาและกิจกรรม"],
  ["health", "heart", "ข้อมูลสุขภาวะ"],
  ["budget", "budget", "งบประมาณ"],
  ["reports", "chart", "รายงานและสถิติ"],
  ["activity-documents", "print", "เอกสารรายชื่อกิจกรรม"],
  ["settings", "settings", "ตั้งค่าโครงการ"],
];
const domains = {
  physical: "สุขภาวะทางกาย",
  mental: "สุขภาวะทางใจ",
  social: "สุขภาวะทางสังคม",
  wisdom: "สุขภาวะทางปัญญา",
};
const statusNames = {
  planned: "วางแผน",
  open: "เปิดเช็กชื่อ",
  closed: "ปิดแล้ว",
  cancelled: "ยกเลิก",
  present: "มาเรียน",
  absent: "ขาด",
  excused: "ลา",
  void: "ยกเลิกรายการ",
  unrecorded: "ยังไม่บันทึก",
  active: "มีสิทธิ์เรียน",
  withdrawn: "ถอนตัว",
  draft: "ร่าง",
  posted: "ยืนยันแล้ว",
  ready: "พร้อมใช้",
  not_eligible: "ไม่มีสิทธิ์ครั้งนี้",
};
const healthNames = {
  chronic_condition: "โรคประจำตัวที่ได้รับแจ้ง",
  drug_allergy: "ประวัติแพ้ยา",
  food_allergy: "ประวัติแพ้อาหาร",
  other_allergy: "การแพ้อื่น ๆ",
  medications: "ยาที่ใช้ตามที่แจ้ง",
  mobility: "การเคลื่อนไหว",
  vision: "การมองเห็น",
  hearing: "การได้ยิน",
  support: "ความต้องการช่วยเหลือ",
};
const healthStates = {
  not_asked: "ยังไม่ได้สอบถาม",
  yes: "มีข้อมูลที่ได้รับแจ้ง",
  none_known: "ไม่มีเท่าที่ทราบ",
  unknown: "ไม่ทราบ",
  declined: "ไม่ประสงค์ให้ข้อมูล",
};
const sources = {
  self: "ผู้สูงอายุแจ้งเอง",
  family: "ญาติแจ้ง",
  health_professional: "บุคลากรสุขภาพแจ้ง",
  document: "เอกสาร",
  other: "อื่น ๆ",
};
const fmtDate = (v, opts = {}) =>
  v
    ? new Intl.DateTimeFormat("th-TH", {
        timeZone: "Asia/Bangkok",
        day: "numeric",
        month: "short",
        year: "numeric",
        ...opts,
      }).format(new Date(v))
    : "ยังไม่ระบุ";
const fmtTime = (v) =>
  v
    ? new Intl.DateTimeFormat("th-TH", {
        timeZone: "Asia/Bangkok",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(v)) + " น."
    : "ไม่ทราบเวลา";
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
function currentFiscalYear(day = today()) {
  const [year, month] = day.split("-").map(Number);
  return year + 543 + (month >= 10 ? 1 : 0);
}
const baht = (v) =>
  v == null
    ? "ยังไม่กำหนด"
    : (v / 100).toLocaleString("th-TH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
const moneyInput = (v) => (v == null ? "" : (v / 100).toFixed(2));
function toSatang(v) {
  if (v === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(v))
    throw Error("จำนวนเงินต้องมีทศนิยมไม่เกิน 2 ตำแหน่ง");
  const [a, b = ""] = v.split(".");
  return Number(a) * 100 + Number(b.padEnd(2, "0"));
}
const state = {
  mode: "public",
  publicProject: null,
  publicCohort: null,
  publicData: null,
  page: "overview",
  meta: null,
  project: null,
  cohort: null,
  session: null,
  healthMember: null,
  query: "",
  filter: "all",
  from: "",
  to: "",
  reference: today(),
  area: "",
  activityFilters: {scope:"current",area_id:"",course_id:"",session_id:"",date_basis:"activity",participants:"registered",from:today().slice(0,8)+"01",to:today()},
  activityReport: null,
  activityOptions: null,
  pageData: null,
  renderVersion: 0,
};
let csrf = "",
  dialogHandler = null,
  toastTimer,
  searchTimer;
const manager = () => ["admin", "manager"].includes(state.meta?.user.role);
const allowed = (p) => state.meta?.user.permissions.includes(p);
function toast(message) {
  $("#toast").textContent = message;
  $("#toast").classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("visible"), 4200);
}
let cloudSession = sessionStorage.getItem("ong_cloud_session") || "";
async function api(path, { method = "GET", body, key, raw = false } = {}) {
  let response;
  try {
    if (window.ONG_CONFIG?.mode === "cloud") {
      const endpoint = window.ONG_CONFIG.apiUrl;
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint || ""))
        throw Error("ยังไม่ได้ตั้งค่าการเชื่อมต่อออนไลน์");
      const url = new URL(path, location.origin);
      const result = await fetch(endpoint, {
        method: "POST", credentials: "omit", redirect: "follow",
        headers: {"Content-Type": "text/plain;charset=utf-8"},
        body: JSON.stringify({method, path:url.pathname, query:Object.fromEntries(url.searchParams), body:body || {}, sessionToken:cloudSession, idempotencyKey:key || crypto.randomUUID()}),
      });
      const payload = await result.json();
      if (payload.ok && payload.data?.session_token) {
        cloudSession = payload.data.session_token;
        sessionStorage.setItem("ong_cloud_session", cloudSession);
      }
      if (payload.data?.signed_out || payload.status === 401 && path !== "/auth/login") {
        cloudSession = ""; sessionStorage.removeItem("ong_cloud_session");
      }
      response = new Response(payload.csv ?? JSON.stringify(payload), {status:payload.ok ? 200 : (payload.status || 500), headers:{"Content-Type": payload.csv !== undefined ? "text/csv;charset=utf-8" : "application/json"}});
    } else {
    response = await fetch("/api" + path, {
      method,
      credentials: "same-origin",
      headers:
        method === "GET"
          ? {}
          : {
              "Content-Type": "application/json",
              "X-CSRF-Token": csrf,
              "Idempotency-Key": key || crypto.randomUUID(),
            },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    }
  } catch {
    throw Error("เชื่อมต่อไม่ได้ ยังไม่ยืนยันว่าบันทึกสำเร็จ โปรดลองอีกครั้ง");
  }
  if (raw && response.ok) return response;
  const json = await response.json();
  if (!response.ok) {
    const err = Error(json.error?.message || "ดำเนินการไม่สำเร็จ");
    err.code = json.error?.code;
    err.details = json.error?.details;
    if (response.status === 401 && state.meta) {
      state.meta = null;
      $("#dialog").close();
      renderLogin("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
    }
    throw err;
  }
  return json.data;
}
async function apiMany(paths) {
  const requests = paths.map(path => {const url = new URL(path,location.origin);return {path:url.pathname,query:Object.fromEntries(url.searchParams)};});
  return api('/read-batch?' + new URLSearchParams({requests:JSON.stringify(requests)}));
}
function pill(status) {
  const color = ["present", "active", "open", "posted", "ready"].includes(
    status,
  )
    ? "green"
    : ["unrecorded", "planned", "draft"].includes(status)
      ? "amber"
      : ["absent", "cancelled", "void", "withdrawn"].includes(status)
        ? "red"
        : "blue";
  return `<span class="pill ${color}">${esc(statusNames[status] || status)}</span>`;
}
function btn(label, action, ic = "", kind = "", attrs = "") {
  return `<button type="button" class="btn ${kind}" data-action="${action}" ${attrs}>${ic ? icon(ic) : ""}${label}</button>`;
}
function pageHead(title, sub, actions = "") {
  return `<header class="page-head"><div><h1>${title}</h1><p>${sub}</p></div><div class="actions">${actions}</div></header>`;
}
function empty(title, desc, action = "") {
  return `<div class="empty">${icon("book")}<h3>${title}</h3><p>${desc}</p>${action}</div>`;
}
function stat(label, value, unit, note, ic) {
  return `<div class="stat"><div class="stat-top">${label}<span class="stat-icon">${icon(ic)}</span></div><div class="stat-value">${value}<span>${unit}</span></div><div class="stat-note">${note}</div></div>`;
}
function select(name, label, options, value = "", attrs = "") {
  return `<div class="field"><label for="f-${name}">${label}</label><select id="f-${name}" name="${name}" ${attrs}>${options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`;
}
function field(name, label, value = "", type = "text", attrs = "", hint = "") {
  return `<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" ${attrs}>${hint ? `<div class="hint">${hint}</div>` : ""}</div>`;
}
function textarea(name, label, value = "", attrs = "") {
  return `<div class="field span2"><label for="f-${name}">${label}</label><textarea id="f-${name}" name="${name}" ${attrs}>${esc(value)}</textarea></div>`;
}
function search(placeholder, id = "search") {
  return `<div class="search">${icon("search")}<input id="${id}" type="search" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(state.query)}" autocomplete="off"></div>`;
}
function showDialog(title, content, handler = null, submit = "บันทึกข้อมูล") {
  dialogHandler = handler;
  $("#dialog").innerHTML =
    `<div class="dialog-head"><h2 id="dialog-title">${title}</h2><button class="icon-btn" data-action="close-dialog" aria-label="ปิดหน้าต่าง">${icon("close")}</button></div><div class="dialog-body">${handler ? `<form id="modal-form"><div class="error hidden" id="form-error" role="alert"></div>${content}<div class="dialog-actions">${btn("ยกเลิก", "close-dialog")}<button type="submit" class="btn primary">${submit}</button></div></form>` : content}</div>`;
  if (!$("#dialog").open) $("#dialog").showModal();
}
function renderLogin(message = "") {
  state.mode = "login";
  ++state.renderVersion;
  document.body.classList.remove("activity-documents-page");
  state.project = null;
  state.cohort = null;
  state.session = null;
  state.page = "overview";
  state.activityReport = null;
  state.activityOptions = null;
  $("#root").innerHTML =
    `<div class="login-page"><section class="login-brand"><img src="./assets/logo.png" alt="องครักษ์โมเดล มหาวิทยาลัยศรีนครินทรวิโรฒ"><span class="eyebrow">ONGKHARAK MODEL</span><h1>เรียนรู้ เติมความสุข<br>ให้ทุกช่วงวัย</h1><p>ระบบบริหารหลักสูตรการพัฒนาสุขภาวะผู้สูงอายุ<br>โครงการขับเคลื่อนการพัฒนาสุขภาวะองค์รวม<br>ตามแนว มศว โมเดล (องครักษ์)</p><div class="welcome-mark" aria-hidden="true"><span></span><span></span><span></span></div></section><main class="login-form-wrap" id="main"><form class="login-form" id="login-form"><div class="lock-label">${icon("lock")} สำหรับทีมเจ้าหน้าที่มหาวิทยาลัย</div><h2>ยินดีต้อนรับ</h2><p class="muted small">เข้าสู่ระบบเพื่อดูแลการเรียนรู้ของผู้สูงอายุ</p><div class="error ${message ? "" : "hidden"}" id="login-error" role="alert">${esc(message)}</div>${field("username", "ชื่อบัญชีผู้ใช้งาน", "", "text", 'required autocomplete="username"')}${field("password", "รหัสผ่าน", "", "password", 'required autocomplete="current-password"')}<button type="submit" class="btn primary">เข้าสู่ระบบ ${icon("arrow")}</button>${btn("กลับไปแดชบอร์ดสาธารณะ", "public-dashboard", "grid", "ghost below")}<p class="footnote">ผู้สูงอายุและวิทยากรไม่ต้องมีบัญชี<br>หากเข้าใช้ไม่ได้ กรุณาติดต่อผู้ดูแลโครงการ</p></form></main></div>`;
}
async function loadMeta(metadata) {
  state.meta = metadata || await api("/me");
  csrf = state.meta.csrf_token;
  if (!state.meta.projects.some((p) => p.id === state.project))
    state.project = (state.meta.projects.find((p) => p.fiscal_year === currentFiscalYear()) || state.meta.projects[0])?.id || null;
  const cohorts = state.meta.cohorts.filter(
    (c) => c.project_id === state.project,
  );
  if (!cohorts.some((c) => c.id === state.cohort))
    state.cohort = cohorts[0]?.id || null;
}
function shell() {
  document.body.classList.toggle("activity-documents-page",state.page === "activity-documents");
  const meta = state.meta,
    cohorts = meta.cohorts.filter((c) => c.project_id === state.project);
  $("#root").innerHTML =
    `<div class="shell"><aside class="sidebar"><div class="brand"><img src="./assets/logo.png" alt="องครักษ์โมเดล มหาวิทยาลัยศรีนครินทรวิโรฒ"><h2>องครักษ์โมเดล</h2><p>ระบบบริหารหลักสูตรสุขภาวะผู้สูงอายุ</p></div><div class="nav-label">พื้นที่การทำงาน</div><nav aria-label="เมนูหลัก">${nav.map(([id, ic, label]) => `<button class="nav-item ${state.page === id ? "active" : ""}" data-nav="${id}" ${state.page === id ? 'aria-current="page"' : ""}>${icon(ic)}${label}</button>`).join("")}<button class="nav-item public-staff-link" data-action="public-dashboard">${icon("grid")}แดชบอร์ดสาธารณะ</button></nav><div class="sidebar-bottom"><strong>มหาวิทยาลัยศรีนครินทรวิโรฒ</strong>เรียนรู้ร่วมกัน เพื่อสุขภาวะที่ดี<div class="brand-line" aria-hidden="true"><i></i><i></i><i></i></div></div></aside><div class="workspace"><header class="topbar"><button class="icon-btn menu-toggle" data-action="menu" aria-label="เปิดเมนู">${icon("menu")}</button><div class="context"><span class="context-label">โครงการ</span><select id="project-context" aria-label="ปีโครงการ">${meta.projects.length ? meta.projects.map((p) => `<option value="${p.id}" ${p.id === state.project ? "selected" : ""}>ปีงบประมาณ ${p.fiscal_year}</option>`).join("") : "<option>ยังไม่มีโครงการ</option>"}</select><select id="cohort-context" aria-label="รุ่นและตำบล">${cohorts.length ? cohorts.map((c) => `<option value="${c.id}" ${c.id === state.cohort ? "selected" : ""}>${esc(c.name)} · ${esc(c.area_name)}</option>`).join("") : "<option>ยังไม่มีรุ่น</option>"}</select></div><div class="user-info"><div class="avatar">${esc(meta.user.display_name.slice(0, 1))}</div><div class="name">${esc(meta.user.display_name)}<div class="role">${{ admin: "ผู้ดูแลระบบ", manager: "ผู้จัดการโครงการ", staff: "เจ้าหน้าที่" }[meta.user.role]}</div></div><button class="icon-btn" data-action="logout" aria-label="ออกจากระบบ" title="ออกจากระบบ">${icon("logout")}</button></div></header>${meta.demo ? '<div class="demo-banner"><span class="dot"></span> พื้นที่สาธิต · ข้อมูลสมมติทั้งหมด · ห้ามบันทึกข้อมูลบุคคลจริง</div>' : ""}<main class="main" id="main" tabindex="-1"><div class="loading">กำลังโหลดข้อมูล…</div></main></div></div>`;
}
function showMobileContext() {
  const project = state.meta.projects.find((p) => p.id === state.project);
  const cohort = state.meta.cohorts.find((c) => c.id === state.cohort);
  const summary = document.createElement("div");
  summary.className = "context-summary";
  summary.textContent = [
    project ? `ปีงบ ${project.fiscal_year}` : "ยังไม่มีโครงการ",
    cohort?.name,
    cohort?.area_name,
  ]
    .filter(Boolean)
    .join(" · ");
  $(".topbar").after(summary);
}
function reportQuery(allCohorts = false) {
  const q = new URLSearchParams();
  if (state.project) q.set("project_id", state.project);
  if (state.cohort && !allCohorts) q.set("cohort_id", state.cohort);
  if (state.from) q.set("from", state.from);
  if (state.to) q.set("to", state.to);
  if (state.area) q.set("area_id", state.area);
  q.set("reference_date", state.reference);
  return q.toString();
}
async function render() {
  state.mode = "staff";
  const request = ++state.renderVersion;
  document.title = `${nav.find((x) => x[0] === state.page)?.[2]} · องครักษ์โมเดล`;
  shell();
  showMobileContext();
  try {
    if (
      !state.cohort &&
      !["settings", "budget", "reports", "activity-documents"].includes(state.page)
    ) {
      $("#main").innerHTML =
        pageHead(
          "เริ่มต้นโครงการของคุณ",
          "เตรียมพื้นที่เรียนรู้ เพื่อสุขภาวะที่ดีของผู้สูงอายุ",
        ) +
        `<div class="card">${empty("ยังไม่มีรุ่นเรียน", "เริ่มจากสร้างโครงการรายปี พื้นที่ และรุ่นเรียน จากนั้นเพิ่มสมาชิกและรายวิชา", manager() ? btn("ตั้งค่าโครงการ", "go-settings", "plus", "primary") : "กรุณาติดต่อผู้จัดการโครงการ")}</div>`;
      return;
    }
    const view = await {
      overview: overviewPage,
      checkin: checkinPage,
      members: membersPage,
      courses: coursesPage,
      health: healthPage,
      budget: budgetPage,
      reports: reportsPage,
      "activity-documents": activityDocumentsPage,
      settings: settingsPage,
    }[state.page]();
    if (request !== state.renderVersion) return;
    $("#main").innerHTML =
      view +
      '<div class="footer-note">โครงการขับเคลื่อนการพัฒนาสุขภาวะองค์รวม ตามแนว มศว โมเดล (องครักษ์) · เวลา Asia/Bangkok</div>';
    if (state.page === 'activity-documents' && $('#activity-filter')) updateActivityChoices(true);
  } catch (e) {
    if (request === state.renderVersion && state.meta)
      $("#main").innerHTML =
        `<div class="error" role="alert">${esc(e.message)}</div><div class="below">${btn("ลองโหลดอีกครั้ง", "refresh", "arrow")}</div>`;
  }
}
function publicShell(data, content) {
  const projects=data?.projects || [], cohorts=data?.cohorts || [];
  return `<div class="shell public-shell"><aside class="sidebar"><div class="brand"><img src="./assets/logo.png" alt="องครักษ์โมเดล มหาวิทยาลัยศรีนครินทรวิโรฒ"><h2>องครักษ์โมเดล</h2><p>หลักสูตรการพัฒนาสุขภาวะผู้สูงอายุ</p></div><div class="nav-label">พื้นที่การทำงาน</div><nav aria-label="เมนูหลัก"><button class="nav-item active" data-action="public-dashboard" aria-current="page">${icon('grid')}ภาพรวมโครงการ</button><a class="nav-item" href="#public-results">${icon('chart')}ผลการดำเนินงาน</a><a class="nav-item" href="#public-activities">${icon('calendar')}กิจกรรมและการเรียนรู้</a><button class="nav-item public-staff-link" data-action="staff-portal">${icon('lock')}สำหรับเจ้าหน้าที่ / แอดมิน</button></nav><div class="sidebar-bottom"><strong>มหาวิทยาลัยศรีนครินทรวิโรฒ</strong>เรียนรู้ร่วมกัน เพื่อสุขภาวะที่ดี<div class="brand-line" aria-hidden="true"><i></i><i></i><i></i></div></div></aside><div class="workspace"><header class="topbar"><button class="icon-btn menu-toggle" data-action="menu" aria-label="เปิดเมนู">${icon('menu')}</button><div class="context"><span class="context-label">โครงการ</span><select id="public-project" aria-label="ปีโครงการ" ${projects.length?'':'disabled'}>${projects.map(p=>`<option value="${p.id}" ${data.project?.id===p.id?'selected':''}>ปีงบประมาณ ${p.fiscal_year}</option>`).join('') || `<option>${data?'ยังไม่มีโครงการ':'กำลังโหลดโครงการ'}</option>`}</select><select id="public-cohort" aria-label="รุ่นและพื้นที่" ${projects.length?'':'disabled'}><option value="">ทุกรุ่น / ทุกพื้นที่</option>${cohorts.map(c=>`<option value="${c.id}" ${data.cohort_id===c.id?'selected':''}>${esc(c.name)} · ${esc(c.area_name)}</option>`).join('')}</select></div><div class="public-access"><span class="pill blue">เปิดให้ทุกคนเข้าชม</span>${btn('เข้าสู่ระบบเจ้าหน้าที่','staff-portal','lock','sm')}</div></header><main class="main" id="main" tabindex="-1">${content}</main></div></div>`;
}
function publicContent(data) {
  if (!data.project) return pageHead('ภาพรวมโครงการ','หลักสูตรการพัฒนาสุขภาวะผู้สูงอายุ')+empty('กำลังเตรียมข้อมูลโครงการ','เมื่อมีข้อมูลโครงการ ระบบจะแสดงผลในหน้านี้');
  const s=data.summary,cohort=data.cohorts.find(c=>c.id===data.cohort_id);
  const rate=s.eligible ? Math.round(s.present/s.eligible*100) : null;
  const progress=s.sessions ? Math.round(s.closed/s.sessions*100) : 0;
  const monthName=m=>new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',month:'short',year:'numeric'}).format(new Date(m+'-01T00:00:00+07:00'));
  const max=Math.max(1,...data.monthly.map(m=>m.present));
  return `${pageHead('ภาพรวมโครงการ','ข้อมูลและผลการดำเนินงาน เพื่อการเรียนรู้และสุขภาวะที่ดีของผู้สูงอายุ',btn('อัปเดตข้อมูล','public-dashboard','arrow'))}
  ${data.demo?'<div class="notice amber">ข้อมูลสาธิตทั้งหมด ไม่ใช่ผลการดำเนินงานจริง</div>':''}
  <section class="welcome"><div><span class="eyebrow">LEARNING & WELL-BEING</span><h2>ร่วมสร้างสุขภาวะที่ดี ในทุกมิติ</h2><p>${esc(data.project.name)}</p><p>${cohort ? esc(cohort.name)+' · '+esc(cohort.area_name) : 'ภาพรวมทุกรุ่นในโครงการ'} · ปีงบประมาณ ${data.project.fiscal_year}</p></div><div class="welcome-mark" aria-hidden="true"><span></span><span></span><span></span></div></section>
  <section class="stats" id="public-results" aria-label="ผลการดำเนินงาน">${stat('สมาชิกในโครงการ',s.members,'คน','นับบุคคลไม่ซ้ำ ณ วันอ้างอิง','users')}${stat('เข้าร่วมจริงแล้ว',s.participants,'คน','ผู้มีบันทึกมาเรียน นับบุคคลไม่ซ้ำ','check')}${stat('ครั้งเรียนที่ปิดแล้ว',s.closed,`/ ${s.sessions}`,'ครั้งจัดกิจกรรมที่ไม่ถูกยกเลิก','book')}${stat('อัตราการเข้าร่วม',rate===null?'—':rate+'%','',`${s.present} มาเรียน / ${s.eligible} สิทธิ์ที่ถึงกำหนด`,'chart')}</section>
  <div class="grid two"><section class="card"><div class="card-head"><h2>ความคืบหน้าการจัดกิจกรรม</h2><span class="pill blue">${progress}%</span></div><div class="card-body"><div class="public-progress-number">${s.closed}<span> / ${s.sessions} ครั้ง</span></div><progress value="${s.closed}" max="${s.sessions||1}" aria-label="จัดกิจกรรมและปิดครั้งเรียนแล้ว"></progress><p class="small muted below">${s.sessions ? `ปิดครั้งเรียนแล้ว ${s.closed} ครั้ง จากแผนกิจกรรม ${s.sessions} ครั้ง` : 'ยังไม่มีกำหนดจัดกิจกรรมในขอบเขตที่เลือก'}</p><div class="notice below">ความก้าวหน้าแสดงการจัดกิจกรรม ยังไม่ใช่ผลการจบหลักสูตรหรือผลประเมินสุขภาพ</div></div></section>
  <section class="card"><div class="card-head"><h2>เรียนรู้ครบทั้ง 4 มิติ</h2><span class="small muted">${s.courses} วิชา</span></div><div class="card-body">${data.domains.map(d=>`<div class="public-domain"><span class="stat-icon">${icon(d.domain==='physical'?'heart':d.domain==='mental'?'heart':d.domain==='social'?'users':'book')}</span><div><strong>${domains[d.domain]}</strong><p class="small muted">${({physical:'เคลื่อนไหว โภชนาการ และการดูแลตัวเอง',mental:'ความสุข อารมณ์ และการเข้าใจตนเอง',social:'ความสัมพันธ์ และการอยู่ร่วมกัน',wisdom:'การเรียนรู้ และทักษะการใช้ชีวิต'})[d.domain]}</p></div><strong>${d.courses} วิชา</strong></div>`).join('')}</div></section></div>
  <section class="card below"><div class="card-head"><h2>การเข้าร่วมกิจกรรมรายเดือน</h2><span class="small muted">จำนวนครั้งการเข้าร่วม (คนนับซ้ำ)</span></div><div class="card-body">${data.monthly.length ? `<div class="public-monthly">${data.monthly.map(m=>`<div class="public-month-row"><span>${monthName(m.month)}</span><progress value="${m.present}" max="${max}" aria-label="${monthName(m.month)} เข้าร่วม ${m.present} ครั้ง"></progress><strong>${m.present.toLocaleString('th-TH')}</strong><span class="small muted">${m.sessions} กิจกรรม</span></div>`).join('')}</div>` : '<p class="muted">ยังไม่มีข้อมูลการเข้าร่วมในช่วงดำเนินงานของปีนี้</p>'}</div></section>
  <section class="card below" id="public-activities"><div class="card-head"><h2>กิจกรรมและการเรียนรู้</h2><span class="small muted">กำหนดการถัดไปและกิจกรรมล่าสุด</span></div>${data.sessions.length ? `<div class="table-wrap"><table><thead><tr><th>วันจัดกิจกรรม</th><th>รายวิชา / กิจกรรม</th><th>รุ่น / พื้นที่</th><th>สถานที่</th><th>สถานะ</th></tr></thead><tbody>${data.sessions.map(s=>`<tr><td>${fmtDate(s.scheduled_start)}<br><span class="small muted">${fmtTime(s.scheduled_start)} – ${fmtTime(s.scheduled_end)}</span></td><td><strong>${esc(s.title)}</strong><br><span class="small muted">${domains[s.domain]}</span></td><td>${esc(s.cohort_name)}<br><span class="small muted">${esc(s.area_name)}</span></td><td>${esc(s.location)}</td><td>${pill(s.status)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="card-body">${empty('ยังไม่มีกำหนดจัดกิจกรรม','ติดตามกำหนดการและผลการดำเนินงานได้จากหน้านี้')}</div>`}</section>
  <div class="notice below">ข้อมูลภาพรวม ณ ${fmtDate(data.generated_at)} ${fmtTime(data.generated_at)} · แสดงรายวิชาที่พร้อมใช้งานและกิจกรรมที่ไม่ถูกยกเลิก<br>ยอดมาเรียนไม่นับกิจกรรมในอนาคต · บันทึกการเข้าเรียนแล้ว ${s.recorded} จาก ${s.eligible} สิทธิ์ที่ถึงกำหนด</div><div class="footer-note">โครงการขับเคลื่อนการพัฒนาสุขภาวะองค์รวม ตามแนว มศว โมเดล (องครักษ์) · มหาวิทยาลัยศรีนครินทรวิโรฒ</div>`;
}
async function renderPublic() {
  state.mode='public';
  if ($('#dialog').open) $('#dialog').close();
  dialogHandler=null;
  const version=++state.renderVersion;
  document.body.classList.remove('activity-documents-page');
  document.title='ภาพรวมโครงการ · องครักษ์โมเดล';
  $('#root').innerHTML=publicShell(state.publicData,pageHead('ภาพรวมโครงการ','ข้อมูลและผลการดำเนินงานสำหรับทุกคน')+'<div class="loading" role="status">กำลังโหลดภาพรวมโครงการ…</div>');
  const query=new URLSearchParams();
  if(state.publicProject)query.set('project_id',state.publicProject);
  if(state.publicCohort)query.set('cohort_id',state.publicCohort);
  try {
    const data=await api('/public/dashboard?'+query);
    if(version!==state.renderVersion || state.mode!=='public')return;
    state.publicData=data;state.publicProject=data.project?.id || null;state.publicCohort=data.cohort_id;
    $('#root').innerHTML=publicShell(data,publicContent(data));
  } catch(err) {
    if(version===state.renderVersion && state.mode==='public')$('#main').innerHTML=pageHead('ภาพรวมโครงการ','ข้อมูลและผลการดำเนินงาน')+`<div class="error" role="alert">${esc(err.message)}</div><div class="below">${btn('ลองโหลดอีกครั้ง','public-dashboard','arrow')}</div>`;
  }
}

async function overviewPage() {
  const {report,sessions,courses,roster} = await api('/views/overview?' + new URLSearchParams({project_id:state.project,cohort_id:state.cohort}));
  state.pageData = { report, sessions, courses };
  const s = report.summary,
    current =
      sessions.find((s) => s.status === "open") ||
      sessions.find((s) => s.status === "planned"),
    c = state.meta.cohorts.find((x) => x.id === state.cohort),
    closed = sessions.filter((s) => s.status === "closed").length;
  return (
    pageHead(
      "ภาพรวมโครงการ",
      "ทุกการเรียนรู้ คือก้าวเล็ก ๆ สู่สุขภาวะที่ดี",
      btn("เพิ่มสมาชิก", "add-member", "plus", "primary"),
    ) +
    `<section class="welcome"><div><span class="eyebrow">LEARNING & WELL-BEING</span><h2>ร่วมสร้างสุขภาวะที่ดี ในทุกมิติ</h2><p>${esc(c?.name)} · ${esc(c?.area_name)} · หลักสูตร ${courses.length} รายวิชา</p></div><div class="welcome-mark" aria-hidden="true"><span></span><span></span><span></span></div></section><div class="stats">${stat("สมาชิกในรุ่น", s.members, "คน", "นับบุคคลไม่ซ้ำ ณ วันอ้างอิง", "users")}${stat("เข้าร่วมจริงแล้ว", s.participants, "คน", "จากการบันทึกมาเรียนในรุ่นนี้", "check")}${stat("ครั้งเรียนที่ปิดแล้ว", closed, `/ ${sessions.length}`, "ยังไม่มีการตัดสินจบหลักสูตร", "book")}${stat("ข้อมูลการเข้าเรียน", s.eligible ? Math.round((s.recorded / s.eligible) * 100) + "%" : "—", "", `${s.recorded} / ${s.eligible} สิทธิ์ที่ถึงกำหนด มีบันทึกแล้ว`, "chart")}</div><div class="grid two"><section class="card"><div class="card-head"><h2>ครั้งเรียนที่กำลังดำเนินการ</h2>${current ? pill(current.status) : ""}</div><div class="card-body">${current ? `<div class="session-feature"><div class="date-block"><strong>${new Date(current.scheduled_start).toLocaleDateString("en-GB", { timeZone: "Asia/Bangkok", day: "numeric" })}</strong><span>${fmtDate(current.scheduled_start, { day: undefined, year: undefined })}</span></div><div><span class="pill blue">วิชาที่ ${current.sequence_no} · ${domains[current.domain]}</span><h3>${esc(current.title)}</h3><div class="session-meta">${icon("clock")}${fmtTime(current.scheduled_start)} – ${fmtTime(current.scheduled_end)}</div><div class="session-meta">${icon("pin")}${esc(current.location)}</div></div></div><div class="separator"></div><div class="progress-info"><span>เช็กชื่อเข้าเรียนแล้ว</span><strong>${roster?.counts.present || 0} / ${roster?.counts.eligible ?? "—"} คน</strong></div><progress value="${roster?.counts.present || 0}" max="${roster?.counts.eligible || 1}" aria-label="จำนวนมาเรียน"></progress><div class="row below"><span class="small muted">${roster ? `ยังไม่บันทึก ${roster.counts.unrecorded} คน` : "เปิดครั้งเรียนเมื่อถึงวันจัด"}</span>${btn("ไปหน้าเช็กชื่อ", "go-checkin", "arrow", "primary", `data-id="${current.id}"`)}</div>` : empty("ยังไม่มีตารางเรียน", "เพิ่มครั้งจัดเรียนในหน้ารายวิชาและกิจกรรม", btn("จัดการรายวิชา", "go-courses", "book"))}</div></section><section class="card"><div class="card-head"><h2>เรียนรู้ครบทั้ง 4 มิติ</h2><span class="small muted">${courses.length} วิชา</span></div><div class="card-body">${Object.entries(
      domains,
    )
      .map(
        ([key, name], i) =>
          `<div class="domain-row"><div class="domain-symbol ${key}">${icon(["leaf", "heart", "users", "spark"][i])}</div><div class="domain-desc">${name}<br><span>${["เคลื่อนไหว โภชนาการ และการดูแลตัวเอง", "ความสุข อารมณ์ และการเข้าใจตนเอง", "ความสัมพันธ์ และการอยู่ร่วมกัน", "การเรียนรู้ และทักษะการใช้ชีวิต"][i]}</span></div><div class="domain-count">${courses.filter((c) => c.domain === key).length} <span class="small muted">วิชา</span></div></div>`,
      )
      .join(
        "",
      )}</div></section></div><section class="card below"><div class="card-head"><h2>เส้นทางการเรียนรู้</h2>${btn("ดูรายวิชาทั้งหมด", "go-courses", "arrow", "ghost")}</div><div class="table-wrap"><table><thead><tr><th>ลำดับ</th><th>รายวิชา</th><th>วันจัดเรียน</th><th>สถานะ</th></tr></thead><tbody>${
      sessions
        .slice(0, 4)
        .map(
          (s) =>
            `<tr><td class="number">${String(s.sequence_no).padStart(2, "0")}</td><td>${esc(s.title)}</td><td>${fmtDate(s.scheduled_start)}</td><td>${pill(s.status)}</td></tr>`,
        )
        .join("") || '<tr><td colspan="4">ยังไม่มีตารางเรียน</td></tr>'
    }</tbody></table></div></section><div class="notice below">${icon("book")} ความก้าวหน้าแสดงการเข้าร่วมเรียนเท่านั้น · ยังไม่กำหนดเกณฑ์จบหลักสูตรและแบบประเมินสุขภาวะ</div>`
  );
}
async function membersPage() {
  const data = await api("/members?cohort_id=" + state.cohort);
  state.pageData = data;
  return (
    pageHead(
      "ทะเบียนสมาชิก",
      "เลขสมาชิกหนึ่งเลข ติดตามการเรียนรู้ได้ข้ามปีและข้ามรุ่น",
      btn("สมัครสมาชิกเดิมเข้ารุ่น", "enroll-existing", "users") +
        btn("เพิ่มสมาชิกใหม่", "add-member", "plus", "primary"),
    ) +
    `<div class="toolbar">${search("ค้นหาชื่อ เลขสมาชิก หรือเลขท้าย")}<span class="small muted">สมาชิก ${data.items.length} คนในรุ่นนี้</span></div><div class="card" id="member-results">${memberTable(data.items)}</div><div class="notice below">ค้นหาบุคคลเดิมก่อนเพิ่มสมาชิก · สมาชิกกลับมาเรียนใช้เลขเดิม · ข้อมูลสุขภาพแสดงเฉพาะหน้าที่มีสิทธิ์</div>`
  );
}
function memberTable(items) {
  const q = state.query.trim().toLowerCase();
  const filtered = items.filter(
    (m) =>
      !q ||
      (/^\d+$/.test(q)
        ? m.sequence_no === Number(q)
        : `${m.first_name} ${m.last_name || ""} ${m.member_number}`
            .toLowerCase()
            .includes(q)),
  );
  return filtered.length
    ? `<div class="table-wrap"><table><thead><tr><th>เลขสมาชิก</th><th>ชื่อ–นามสกุล</th><th>หมู่บ้าน</th><th>วันที่สมัครทะเบียน</th><th>สถานะในรุ่น</th><th></th></tr></thead><tbody>${filtered.map((m) => `<tr><td class="number">${esc(m.member_number)}</td><td><div class="person"><div class="avatar">${esc(m.first_name.slice(0, 1))}</div><div class="person-name">${esc(m.first_name)} ${esc(m.last_name)}</div></div></td><td>${esc(m.village || "ยังไม่ระบุ")}</td><td>${fmtDate(m.created_at)}</td><td>${pill(m.enrollment_status)}</td><td>${btn("ดูประวัติ", "member-detail", "arrow", "sm", `data-id="${m.id}"`)}</td></tr>`).join("")}</tbody></table></div><div class="table-foot"><span>แสดง ${filtered.length} คน</span><span>เลขสมาชิกถาวร · ไม่ออกเลขใหม่เมื่อเปลี่ยนปี</span></div>`
    : empty(
        "ไม่พบสมาชิก",
        "ลองค้นด้วยชื่อหรือเลขสมาชิกอื่น หรือเพิ่มสมาชิกใหม่",
      );
}
async function checkinPage() {
  const view = await api('/views/checkin?' + new URLSearchParams({cohort_id:state.cohort,session_id:state.session || ''}));
  const sessions = view.sessions;
  state.session = view.roster?.session.id || null;
  if (!state.session)
    return (
      pageHead(
        "เช็กชื่อเข้าเรียน",
        "เลือกรายวิชาและครั้งจัดเรียน เพื่อบันทึกการเข้าร่วม",
      ) +
      `<div class="card">${empty("ยังไม่มีครั้งจัดเรียน", "เพิ่มตารางในหน้ารายวิชาและกิจกรรม", btn("จัดการรายวิชา", "go-courses", "book"))}</div>`
    );
  const data = view.roster;
  state.pageData = { ...data, sessions };
  const { session: s, counts } = data;
  return (
    pageHead(
      "เช็กชื่อเข้าเรียน",
      "ค้นหา ยืนยันบุคคล และบันทึกเวลาเข้าร่วมจริง",
      s.status === "open"
        ? btn("ปิดครั้งเรียน", "close-session", "lock")
        : s.status === "planned"
          ? btn("เปิดเช็กชื่อ", "open-session", "check", "primary")
          : s.status === "closed" &&
              (manager() || allowed("attendance.correct"))
            ? btn("เปิดครั้งเรียนอีกครั้ง", "reopen-session", "edit")
            : "",
    ) +
    `<section class="card session-select"><div><label for="session-context">ครั้งจัดเรียน · ${esc(state.meta.cohorts.find((c) => c.id === state.cohort)?.name)}</label><select id="session-context">${sessions.map((x) => `<option value="${x.id}" ${x.id === s.id ? "selected" : ""}>วิชาที่ ${x.sequence_no} · ${esc(x.title)} · ${fmtDate(x.scheduled_start)}${x.type === "makeup" ? " · ชดเชย" : ""}</option>`).join("")}</select><div class="session-meta below">${icon("pin")}${esc(s.location)} · ${fmtTime(s.scheduled_start)} – ${fmtTime(s.scheduled_end)}</div></div>${pill(s.status)}</section><div class="stats">${stat("ผู้มีสิทธิ์ในครั้งนี้", counts.eligible, "คน", "ตามสถานะ ณ วันจัดเรียน", "users")}${stat("มาเรียนแล้ว", counts.present, "คน", "บันทึกยืนยันจากระบบแล้ว", "check")}${stat("ยังไม่บันทึก", counts.unrecorded, "คน", "ยังไม่บันทึก ไม่เท่ากับขาด", "clock")}${stat("ลา / ขาด", data.items.filter((e) => ["absent", "excused"].includes(e.attendance?.status)).length, "คน", "จากรายการที่เจ้าหน้าที่ตรวจแล้ว", "book")}</div><div class="toolbar">${search("ค้นหาชื่อ เลขสมาชิก หรือเลขท้าย")}<div class="filter-tabs">${[
      ["all", "ทั้งหมด"],
      ["present", "มาแล้ว"],
      ["unrecorded", "ยังไม่บันทึก"],
    ]
      .map(
        ([k, n]) =>
          `<button class="tab ${state.filter === k ? "active" : ""}" data-filter="${k}">${n}</button>`,
      )
      .join(
        "",
      )}</div></div><div class="card" id="roster-results">${rosterTable(data)}</div><div class="notice blue below">${icon("lock")} แสดงเฉพาะผู้มีสิทธิ์เรียนในวันที่จัด · หากเลขท้ายตรงกันหลายคน ให้เลือกชื่อที่ถูกต้อง · เวลาที่แสดงเป็นเวลาประเทศไทย</div>`
  );
}
function rosterTable(data) {
  const q = state.query.trim().toLowerCase(),
    filtered = data.items.filter(
      (m) =>
        (!q ||
          (/^\d+$/.test(q)
            ? Number(m.member_number.split("-")[1]) === Number(q)
            : `${m.first_name} ${m.last_name || ""} ${m.member_number}`
                .toLowerCase()
                .includes(q))) &&
        (state.filter === "all" ||
          (m.attendance?.status === "present"
            ? "present"
            : !m.attendance || m.attendance.status === "void"
              ? "unrecorded"
              : "other") === state.filter),
    );
  return filtered.length
    ? `${q && filtered.length > 1 ? '<div class="notice amber">พบหลายคน กรุณาเลือกและตรวจชื่อก่อนเช็กชื่อ</div>' : ""}<div class="table-wrap"><table><thead><tr><th>เลขสมาชิก</th><th>ชื่อ–นามสกุล</th><th>หมู่บ้าน</th><th>สถานะ</th><th>เวลาเข้าร่วม</th><th>ดำเนินการ</th></tr></thead><tbody>${filtered
        .map((m) => {
          const a = m.attendance,
            st = !a || a.status === "void" ? "unrecorded" : a.status;
          return `<tr><td class="number">${esc(m.member_number)}</td><td class="person-name">${esc(m.first_name)} ${esc(m.last_name)}</td><td>${esc(m.village || "—")}</td><td>${pill(st)}</td><td>${a?.status === "present" ? fmtTime(a.event_at) : "—"}</td><td>${a ? `${a.status === "present" ? '<span class="small muted">บันทึกแล้ว</span>' : ""}${manager() || allowed("attendance.correct") ? btn("แก้ไข", "correct-attendance", "edit", "sm", `data-id="${a.id}"`) : ""}` : data.session.status === "open" ? btn("เช็กชื่อ", "check-member", "check", "check sm", `data-id="${m.id}"`) : '<span class="small muted">ยังไม่เปิด / ปิดแล้ว</span>'}</td></tr>`;
        })
        .join(
          "",
        )}</tbody></table></div><div class="table-foot"><span>แสดง ${filtered.length} จาก ${data.items.length} คน</span><span>บันทึกทีละบุคคล</span></div>`
    : empty(
        "ไม่พบรายชื่อที่ตรงกัน",
        "ตรวจการสมัครรุ่นและวันที่เริ่มมีสิทธิ์เรียน หรือเปลี่ยนคำค้น",
      );
}
async function coursesPage() {
  const [courses, sessions] = await apiMany([
    `/cohorts/${state.cohort}/courses`,
    "/sessions?cohort_id=" + state.cohort,
  ]);
  state.pageData = { courses, sessions };
  return (
    pageHead(
      "รายวิชาและกิจกรรม",
      "ออกแบบการเรียนรู้ใน 4 มิติ พร้อมตารางเรียนและกิจกรรมย่อย",
      manager() || allowed("course.write")
        ? btn("เพิ่มรายวิชา", "add-course", "plus", "primary")
        : "",
    ) +
    `<div class="notice amber">รายวิชาร่างต้องตรวจทานชื่อ เนื้อหา คณะผู้สอน และวันจัดก่อนใช้งานจริง · การเรียนชดเชยอ้างอิงวิชาเดิม</div><div class="course-grid below">${
      courses
        .map(
          (c) =>
            `<article class="course-card"><div class="row"><span class="course-no">รายวิชา ${String(c.sequence_no).padStart(2, "0")}</span><span class="pill ${c.domain === "mental" ? "pink" : c.domain === "social" ? "amber" : "blue"}">${domains[c.domain]}</span></div><h3>${esc(c.title)}</h3><p>${esc(c.faculty || "รอระบุคณะผู้สอน")} · ${esc(c.instructors || "รอระบุวิทยากร")}</p><div class="session-meta">${icon("calendar")}${
              sessions
                .filter((s) => s.course_id === c.id)
                .map((s) => fmtDate(s.scheduled_start))
                .join(" / ") || "ยังไม่กำหนดวันจัด"
            }</div><footer>${pill(c.status)}${btn("รายละเอียดและตาราง", "course-detail", "arrow", "ghost", `data-id="${c.id}"`)}</footer></article>`,
        )
        .join("") ||
      `<div class="card span2">${empty("ยังไม่มีรายวิชา", "เพิ่มรายวิชาได้ตามหลักสูตรของรุ่น จำนวนวิชาไม่ถูกจำกัดไว้ที่ 16")}</div>`
    }</div>`
  );
}
async function healthPage() {
  if (!allowed("health.read"))
    return (
      pageHead(
        "ข้อมูลสุขภาวะ",
        "ข้อมูลจำกัดสิทธิ์สำหรับเจ้าหน้าที่ที่ได้รับมอบหมาย",
      ) +
      `<div class="card">${empty("บัญชีนี้ไม่มีสิทธิ์อ่านข้อมูลสุขภาพ", "ผู้จัดการโครงการต้องได้รับสิทธิ์สุขภาพเพิ่มเติมเช่นเดียวกับเจ้าหน้าที่ทั่วไป")}</div>`
    );
  const [members, policies] = await apiMany(["/members?cohort_id=" + state.cohort, "/privacy-policies"]);
  if (!members.items.some((m) => m.id === state.healthMember))
    state.healthMember = members.items[0]?.id || null;
  const health =
    state.healthMember && state.meta.health_configured
      ? await api(`/members/${state.healthMember}/health-snapshots`)
      : { items: [] };
  const consents = state.healthMember
    ? await api(`/members/${state.healthMember}/consents`)
    : [];
  state.pageData = { members: members.items, health, policies, consents };
  const current = members.items.find((m) => m.id === state.healthMember),
    latest = health.items[0];
  return (
    pageHead(
      "ข้อมูลสุขภาวะ",
      "ประวัติที่ได้รับแจ้ง แยกจากผลตรวจและการวินิจฉัย",
      state.healthMember && allowed("health.write")
        ? btn("ฐานการเก็บ / ความยินยอม", "consent", "lock") +
            btn(
              "บันทึกประวัติใหม่",
              "add-health",
              "plus",
              "primary",
              !state.meta.health_configured ? "disabled" : "",
            )
        : "",
    ) +
    `<div class="notice blue">${icon("lock")} เปิดข้อมูลตามสิทธิ์และบันทึกประวัติการเข้าถึง · ช่องว่างหมายถึงยังไม่มีข้อมูล ไม่ได้หมายถึงไม่มีโรค</div><div class="health-grid below"><aside class="card health-list">${members.items.map((m) => `<button class="health-person ${m.id === state.healthMember ? "active" : ""}" data-health-member="${m.id}"><span class="number">${esc(m.member_number)}</span>${esc(m.first_name)} ${esc(m.last_name)}</button>`).join("") || empty("ยังไม่มีสมาชิก", "เพิ่มสมาชิกในทะเบียนก่อน")}</aside><div class="grid"><section class="card health-private"><div class="card-head"><h2>${current ? `${esc(current.first_name)} ${esc(current.last_name)}` : "ประวัติที่ได้รับแจ้ง"}</h2><span class="pill blue">${health.items.length} ชุดข้อมูล</span></div><div class="card-body">${!state.meta.health_configured ? empty("ยังไม่เปิดเก็บข้อมูลสุขภาพ", "ต้องตั้งกุญแจเข้ารหัสและนโยบายที่ผู้รับผิดชอบอนุมัติก่อน") : latest ? (latest.restricted ? '<div class="notice amber">ระงับการใช้งานข้อมูลตามสถานะฐานการเก็บ/ความยินยอม ส่งให้ผู้รับผิดชอบตรวจสอบแล้ว</div>' : `<div class="small muted">ได้รับข้อมูล ${fmtDate(latest.recorded_on)} · ${sources[latest.source_type]} · ข้อมูลที่ได้รับแจ้ง</div>${latest.topics.map((t) => `<div class="topic-row"><div>${healthNames[t.topic]}${t.detail ? `<p>${esc(t.detail)}</p>` : ""}</div><span class="pill ${t.response_state === "not_asked" ? "amber" : "blue"}">${healthStates[t.response_state]}</span></div>`).join("")}`) : empty("ยังไม่มีประวัติที่ได้รับแจ้ง", "เมื่อมีฐานการเก็บที่ใช้ได้ จึงบันทึกข้อมูลตามที่สมาชิกให้จริง")}<div class="below actions">${health.items.length ? btn("ดูประวัติทุกครั้ง", "health-history", "clock") : ""}${allowed("health.export") && health.items.length ? btn("ส่งออกตามสิทธิ์", "health-export", "download") : ""}</div></div></section><section class="card"><div class="card-head"><h2>ผลตรวจและแบบประเมิน</h2><span class="pill amber">รอกำหนด</span></div><div class="card-body"><p class="small muted">ยังไม่กำหนดแบบประเมิน เครื่องมือ และเกณฑ์ที่รับรอง จึงยังไม่มีคะแนนรวมสุขภาวะหรือการแปลผลก่อน–หลัง</p></div></section></div></div>`
  );
}
async function budgetPage() {
  if (!manager())
    return (
      pageHead("งบประมาณ", "งบประมาณบริหารโดยส่วนกลางโครงการ") +
      `<div class="card">${empty("ต้องใช้สิทธิ์ผู้จัดการโครงการ", "เจ้าหน้าที่ไม่มีสิทธิ์งบประมาณโดยปริยาย")}</div>`
    );
  if (!state.project)
    return (
      pageHead("งบประมาณ", "สร้างโครงการก่อนกำหนดวงเงิน") +
      empty("ยังไม่มีโครงการ", "ไปที่ตั้งค่าโครงการ")
    );
  const data = await api("/budget?project_id=" + state.project);
  state.pageData = data;
  return (
    pageHead(
      "งบประมาณโครงการ",
      "ติดตามวงเงิน การจัดสรรภายใน และค่าใช้จ่ายที่ยืนยันแล้ว",
      btn("จัดสรรงบ", "allocate", "budget") +
        btn("เพิ่มค่าใช้จ่าย", "add-expense", "plus", "primary"),
    ) +
    `<div class="stats">${stat("วงเงินโครงการ", data.project.budget_satang == null ? "—" : baht(data.project.budget_satang), "บาท", data.project.budget_satang == null ? "ยังไม่กำหนดวงเงิน" : "วงเงินที่ผู้จัดการกำหนด", "budget")}${stat("จัดสรรแล้ว", baht(data.allocated_satang), "บาท", "รวมรายวิชาและส่วนกลาง ไม่บวกงบย่อยซ้ำ", "book")}${stat("ใช้จ่ายจริง", baht(data.spent_satang), "บาท", "นับเฉพาะรายการยืนยันแล้ว", "check")}${stat("คงเหลือ", data.remaining_satang == null ? "—" : baht(data.remaining_satang), "บาท", "วงเงินโครงการ − ใช้จ่ายจริง", "chart")}</div><div class="notice">ตัวกรองรุ่นไม่มีผลต่อหน้านี้: แสดงงบทั้งโครงการปี ${data.project.fiscal_year} · งบกิจกรรมย่อยเป็นส่วนหนึ่งของงบวิชา · ยืนยันในระบบไม่ได้หมายถึงผ่านการเบิกจ่ายทางการ</div><section class="card below"><div class="card-head"><h2>รายการค่าใช้จ่าย</h2><span class="small muted">${data.expenses.length} รายการ</span></div><div class="table-wrap"><table><thead><tr><th>วันที่</th><th>รายการ / ตำแหน่ง</th><th>จำนวนเงิน (บาท)</th><th>สถานะ</th><th>ดำเนินการ</th></tr></thead><tbody>${data.expenses.map((e) => `<tr><td>${fmtDate(e.spent_on)}</td><td><div class="person-name">${esc(e.description)}</div><span class="small muted">${esc(e.activity_title || e.course_title || "ส่วนกลาง")} · ${esc(e.category)}</span></td><td class="budget-amount">${baht(e.amount_satang)}</td><td>${pill(e.status)}</td><td><div class="actions">${e.status === "draft" ? btn("ยืนยัน", "post-expense", "check", "sm", `data-id="${e.id}"`) : ""}${e.status !== "void" ? btn("ยกเลิก", "void-expense", "", "sm danger", `data-id="${e.id}"`) : esc(e.void_reason)}</div></td></tr>`).join("") || '<tr><td colspan="5">ยังไม่มีรายการค่าใช้จ่าย</td></tr>'}</tbody></table></div></section><section class="card below"><div class="card-head"><h2>วงเงินจัดสรรภายใน</h2><span class="small muted">ยังไม่จัดสรร ${baht(data.unallocated_satang)} ${data.unallocated_satang == null ? "" : "บาท"}</span></div><div class="table-wrap"><table><thead><tr><th>ตำแหน่ง</th><th>ระดับงบ</th><th>วงเงิน (บาท)</th></tr></thead><tbody>${data.allocations.map((a) => `<tr><td>${esc(a.activity_title || a.course_title || "ส่วนกลาง")}</td><td>${{ central: "ส่วนกลาง", course: "รายวิชา", subactivity: "กิจกรรมย่อย (รวมอยู่ในวิชาแล้ว)" }[a.scope]}</td><td class="budget-amount">${baht(a.amount_satang)}</td></tr>`).join("") || '<tr><td colspan="3">ยังไม่จัดสรรงบ</td></tr>'}</tbody></table></div></section>`
  );
}
async function activityDocumentsPage() {
  if (!allowed('report.export')) return pageHead('เอกสารรายชื่อกิจกรรม','ส่งออกรายชื่อสำหรับลงนามและแนบหลักฐาน') + empty('บัญชีนี้ไม่มีสิทธิ์ส่งออก','ติดต่อแอดมินเพื่อกำหนดสิทธิ์ส่งออกรายงานทั่วไป');
  if (!state.project) return pageHead('เอกสารรายชื่อกิจกรรม','เลือกปีโครงการก่อนส่งออกรายชื่อ') + empty('ยังไม่มีโครงการ','สร้างโครงการ รุ่น และครั้งจัดกิจกรรมก่อน');
  state.activityOptions = await api('/reports/activity-options?'+new URLSearchParams({project_id:state.project}));
  const f = state.activityFilters;
  return pageHead('เอกสารรายชื่อกิจกรรม','เลือกรายวิชา ครั้งจัดกิจกรรม และช่วงวัน เพื่อส่งออกรายชื่อหรือพิมพ์เอกสารลงลายมือชื่อ') +
    `<section class="card activity-controls no-print"><div class="card-head"><h2>กำหนดรายชื่อและช่วงวัน</h2></div><div class="card-body"><form id="activity-filter"><div class="form-grid">
    ${select('scope','ขอบเขตรุ่น',[["current","รุ่นที่เลือกด้านบน"],["all","ทุกรุ่นในโครงการ"]],f.scope)}
    ${select('area_id','พื้นที่',[["","ทุกพื้นที่"],...state.meta.areas.map(a=>[a.id,a.name])],f.area_id)}
    ${select('date_basis','ช่วงวันที่อิงจาก',[["activity","วันจัดกิจกรรม"],["enrollment","วันที่บันทึกสมัครเข้ารุ่น"]],f.date_basis)}
    ${select('participants','ประเภทรายชื่อ',[["registered","ผู้ลงทะเบียนที่มีสิทธิ์ / ใบลงลายมือชื่อ"],["present","เฉพาะผู้ที่เช็กชื่อมาเรียนแล้ว"]],f.participants)}
    ${field('from','ตั้งแต่วันที่',f.from,'date','required')}${field('to','ถึงวันที่ (รวมวันสิ้นสุด)',f.to,'date','required')}
    ${select('course_id','รายวิชา / กิจกรรม',[["","ทุกรายวิชา"]],f.course_id)}
    ${select('session_id','ครั้งจัดกิจกรรม',[["","ทุกครั้งตามช่วงวัน"]],f.session_id)}
    </div><p class="hint below">ช่วงวันรวมวันแรกและวันสุดท้ายตามเวลาไทย · วันที่ลงทะเบียนหมายถึงวันที่บันทึกสมัครเข้ารุ่น · ระบบแยกเอกสารให้แต่ละครั้งจัดกิจกรรม</p>
    <div class="error hidden below" id="activity-error" role="alert"></div><div class="actions below">
    <button class="btn" type="submit" value="preview">${icon('users')}แสดงรายชื่อ</button>
    <button class="btn" type="submit" value="csv">${icon('download')}ส่งออก CSV (Excel)</button>
    <button class="btn primary" type="submit" value="print">${icon('print')}พิมพ์ / บันทึก PDF</button></div>
    <p class="hint below">เมื่อหน้าพิมพ์เปิด เลือก “บันทึกเป็น PDF” และปิดหัวกระดาษ/ท้ายกระดาษของเบราว์เซอร์ เอกสารมีเลขอ้างอิงและช่องลงนามอยู่แล้ว</p></form></div></section>
    <section id="activity-preview" class="below" aria-live="polite">${state.activityReport ? activityDocumentMarkup(state.activityReport) : '<div class="notice no-print">เลือกตัวกรองแล้วกดแสดงรายชื่อ ระบบจะไม่ถือว่าผู้ลงทะเบียนทุกคนมาเข้าร่วมแล้ว</div>'}</section>`;
}
function clearActivityPreview() {
  state.activityReport = null;
  if ($('#activity-preview')) $('#activity-preview').innerHTML = '<div class="notice no-print">ตัวกรองมีการเปลี่ยนแปลง กดแสดงรายชื่อหรือส่งออกเพื่อใช้ตัวกรองล่าสุด</div>';
}
function updateActivityChoices(initial = false) {
  const form = $('#activity-filter');
  if (!form || !state.activityOptions) return;
  const f = initial ? state.activityFilters : Object.fromEntries(new FormData(form));
  if (!state.cohort) form.elements.scope.value = f.scope = 'all';
  const cohortIds = state.meta.cohorts.filter(c=>c.project_id===state.project && (f.scope==='all'||c.id===state.cohort) && (!f.area_id||c.area_id===Number(f.area_id))).map(c=>c.id);
  const courses = state.activityOptions.courses.filter(c=>cohortIds.includes(c.cohort_id));
  const refill = (el, choices, current) => {el.innerHTML = choices.map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join(''); el.value = choices.some(([id])=>String(id)===String(current)) ? current : '';};
  refill(form.elements.course_id, [['','ทุกรายวิชา'],...courses.map(c=>[c.id,`${c.sequence_no}. ${c.title} · ${state.meta.cohorts.find(co=>co.id===c.cohort_id)?.name || ''}`])], f.course_id);
  const courseId = form.elements.course_id.value;
  const sessions = state.activityOptions.sessions.filter(s=>courses.some(c=>c.id===s.course_id) && (!courseId||s.course_id===Number(courseId)));
  refill(form.elements.session_id,[['','ทุกครั้งตามช่วงวัน'],...sessions.map(s=>[s.id,`${fmtDate(s.scheduled_start)} ${fmtTime(s.scheduled_start)} · ${courses.find(c=>c.id===s.course_id)?.title} · ${statusNames[s.status]}`])], f.session_id);
}
async function submitActivityDocument(form, values, action) {
  if (form.dataset.busy) return;
  const error = $('#activity-error'), buttons = [...form.querySelectorAll('button[type="submit"]')];
  error.classList.add('hidden');
  form.dataset.busy = 'true'; buttons.forEach(b=>b.disabled=true);
  const projectId = state.project;
  const requestValues = JSON.stringify(values);
  const isCurrent = () => form.isConnected && state.page==='activity-documents' && state.project===projectId && JSON.stringify(Object.fromEntries(new FormData(form)))===requestValues;
  const filters = {project_id:projectId,cohort_id:values.scope==='current'?state.cohort:null,
    area_id:values.area_id,course_id:values.course_id,session_id:values.session_id,
    date_basis:values.date_basis,participants:values.participants,from:values.from,to:values.to};
  state.activityFilters = values;
  clearActivityPreview();
  $('#activity-preview').innerHTML = '<div class="notice no-print">กำลังจัดทำเอกสารตามตัวกรอง…</div>';
  try {
    const csv = action === 'csv';
    const result = await api('/activity-exports',{method:'POST',body:{filters,format:csv?'csv':'document'},raw:csv});
    if (csv) {
      await download(result,`activity-roster-${values.date_basis}-${values.from}-${values.to}.csv`);
      toast('ส่งออกรายชื่อตามช่วงวันและกิจกรรมแล้ว');
      if (isCurrent()) $('#activity-preview').innerHTML = '<div class="notice no-print">ดาวน์โหลด CSV แล้ว กดแสดงรายชื่อเพื่อดูตัวอย่างเอกสาร</div>';
    } else if (isCurrent()) {
      state.activityReport = result;
      $('#activity-preview').innerHTML = activityDocumentMarkup(result);
      if (action==='print' && result.total_rows) {
        await document.fonts.ready;
        await Promise.all([...$('#activity-preview').querySelectorAll('img')].map(img=>img.decode().catch(()=>{})));
        if (isCurrent()) window.print();
      } else $('#activity-preview').scrollIntoView({block:'start',behavior:'smooth'});
    }
  } catch (err) {
    if (form.isConnected) {clearActivityPreview();error.textContent=err.message;error.classList.remove('hidden');}
  } finally {delete form.dataset.busy;buttons.forEach(b=>b.disabled=false);}
}

async function reportsPage() {
  const all = state.filter === "all-cohorts",
    data = await api("/reports/attendance-matrix?" + reportQuery(all));
  state.pageData = data;
  const s = data.summary;
  return (
    `<div class="print-only print-header"><img class="print-logo" src="./assets/logo.png" alt="องครักษ์โมเดล"><div>ระบบบริหารหลักสูตรสุขภาวะผู้สูงอายุ · มหาวิทยาลัยศรีนครินทรวิโรฒ<br>${state.meta.demo ? "ข้อมูลสาธิตทั้งหมด" : ""}</div></div>` +
    pageHead(
      "รายงานและสถิติ",
      "ข้อมูลจากตัวกรองเดียวกัน ทั้งหน้าจอ ไฟล์ CSV และหน้าพิมพ์",
      (allowed("report.export") ? btn("เอกสารรายชื่อกิจกรรม", "activity-documents", "users") : "") +
      btn("พิมพ์รายงาน", "print", "print") +
        (allowed("report.export")
          ? btn("ส่งออก CSV", "export", "download", "primary")
          : ""),
    ) +
    `<form id="report-filter" class="card filters">${select(
      "scope",
      "ขอบเขตรุ่น",
      [
        ["current", "รุ่นที่เลือก"],
        ["all", "ทุกรุ่นในโครงการ"],
      ],
      all ? "all" : "current",
    )}${select("area", "พื้นที่", [["", "ทุกพื้นที่"], ...state.meta.areas.map((a) => [a.id, a.name])], state.area)}${field("from", "วันจัดเรียนตั้งแต่", state.from, "date")}${field("to", "ถึงวันที่", state.to, "date")}${field("reference", "วันอ้างอิงสมาชิก", state.reference, "date", "required")}<button class="btn primary">แสดงรายงาน</button></form><div class="stats">${stat("สมาชิก ณ วันอ้างอิง", s.members, "คน", "บุคคลไม่ซ้ำที่มีสิทธิ์ในขอบเขต", "users")}${stat("ผู้เข้าร่วมจริงไม่ซ้ำ", s.participants, "คน", `${s.attendances} รายการมาเรียน`, "check")}${stat("อัตรามาเรียน", s.eligible ? ((s.attendances / s.eligible) * 100).toFixed(1) + "%" : "—", "", `${s.attendances} มาเรียน / ${s.eligible} สิทธิ์`, "chart")}${stat("ความครบถ้วน", s.eligible ? ((s.recorded / s.eligible) * 100).toFixed(1) + "%" : "—", "", `${s.recorded} บันทึก / ${s.eligible} สิทธิ์`, "book")}</div><div class="notice">ตัวกรอง: ปี ${state.meta.projects.find((p) => p.id === state.project)?.fiscal_year || "ทุกปี"} · ${all ? "ทุกรุ่น" : esc(state.meta.cohorts.find((c) => c.id === state.cohort)?.name || "ทุกรุ่น")} · ${state.area ? esc(state.meta.areas.find((a) => a.id === Number(state.area))?.name) : "ทุกพื้นที่"} · ${state.from || "ไม่จำกัดวันเริ่ม"} ถึง ${state.to || "วันนี้"} · อ้างอิงสมาชิก ${fmtDate(data.filters.reference_date)}<br>ออกเมื่อ ${fmtDate(data.generated_at)} ${fmtTime(data.generated_at)} · ไม่รวมครั้งในอนาคตและครั้งที่ยกเลิก · ยังไม่บันทึก ${s.unrecorded} / ลา ${s.excused} / ขาด ${s.absent}</div><section class="card below"><div class="card-head"><h2>ตารางการเข้าเรียน</h2><span class="small muted">${data.members.length} คน · ${data.sessions.length} ครั้ง</span></div><div class="table-wrap"><table class="matrix"><thead><tr><th>เลขสมาชิก</th><th>ชื่อ–นามสกุล</th>${data.sessions.map((s) => `<th class="course-heading">${esc(s.title)}<br>${fmtDate(s.scheduled_start)}</th>`).join("")}<th>วิชาที่มาเรียน</th></tr></thead><tbody>${data.members.map((m) => `<tr><td class="number">${esc(m.member_number)}</td><td>${esc(m.first_name)} ${esc(m.last_name)}</td>${m.cells.map((c) => `<td class="state">${c === "not_eligible" ? "—" : pill(c)}</td>`).join("")}<td>${m.attended_courses} / ${m.required_courses}</td></tr>`).join("") || `<tr><td colspan="${data.sessions.length + 3}">ยังไม่มีข้อมูลตามตัวกรอง</td></tr>`}</tbody></table></div></section>${s.spent_satang !== null ? `<div class="notice below">ใช้จ่ายจริงในขอบเขต ${baht(s.spent_satang)} บาท · ค่าใช้จ่ายต่อผู้เข้าร่วมไม่ซ้ำ ${s.participants ? baht(Math.round(s.spent_satang / s.participants)) + " บาท" : "คำนวณไม่ได้ (ตัวหารเป็นศูนย์)"}<br>${data.definitions.expenses}</div>` : ""}<div class="notice below">${data.definitions.attendance} · ความก้าวหน้านับวิชาไม่ซ้ำ แม้เข้าเรียนชดเชยหลายครั้ง · ${data.definitions.completion}</div>`
  );
}
async function settingsPage() {
  const meta = state.meta,
    p = meta.projects.find((p) => p.id === state.project);
  let users = [],
    audit = [],
    requests = [];
  if (meta.user.role === "admin")
    [users, audit, requests] = await apiMany(["/users", "/audit-events", "/data-requests"]);
  state.pageData = { users, audit, requests };
  return (
    pageHead(
      "ตั้งค่าโครงการ",
      "ปีงบประมาณ พื้นที่ รุ่น และการเข้าถึงข้อมูล",
      btn("เปลี่ยนรหัสผ่าน", "change-password", "lock"),
    ) +
    `<div class="grid equal"><section class="card"><div class="card-head"><h2>โครงการรายปี</h2>${meta.user.role === "admin" ? btn("เพิ่มโครงการ", "add-project", "plus", "sm") : ""}</div><div class="card-body">${p ? `<span class="eyebrow">ปีงบประมาณ ${p.fiscal_year}</span><h3 class="below">${esc(p.name)}</h3><div class="list-row"><span>ผู้รับผิดชอบ</span><span>${esc(p.owner || "ยังไม่ระบุ")}</span></div><div class="list-row"><span>สถานะ</span>${pill(p.status)}</div>${manager() ? `<div class="list-row"><span>วงเงิน (บาท)</span><strong>${baht(p.budget_satang)}</strong></div><div class="below">${btn("แก้ไขโครงการและวงเงิน", "edit-project", "edit")}</div>` : ""}` : empty("ยังไม่มีโครงการ", "เพิ่มปีงบประมาณที่ผู้รับผิดชอบกำหนด")}</div></section><section class="card"><div class="card-head"><h2>พื้นที่และรุ่นเรียน</h2><div class="actions">${meta.user.role === "admin" ? btn("เพิ่มพื้นที่", "add-area", "plus", "sm") : ""}${manager() && p ? btn("เพิ่มรุ่น", "add-cohort", "plus", "sm") : ""}</div></div><div class="card-body">${
      meta.cohorts
        .filter((c) => c.project_id === state.project)
        .map(
          (c) =>
            `<div class="list-row"><div>${esc(c.name)}<div class="small muted">${esc(c.area_name)}</div></div><span class="small muted">เป้าหมาย ${c.capacity || "ยังไม่กำหนด"} คน</span></div>`,
        )
        .join("") || '<p class="muted small">ยังไม่มีรุ่นในโครงการนี้</p>'
    }<div class="notice below">จำนวนเป้าหมายไม่ใช่เพดานที่ตัดสิทธิ์อัตโนมัติ · เกณฑ์จบหลักสูตรยังไม่กำหนด</div></div></section><section class="card"><div class="card-head"><h2>ข้อมูลสุขภาพและนโยบาย</h2><span class="pill ${meta.health_configured ? "blue" : "amber"}">${meta.health_configured ? "มีการตั้งค่า" : "รอตั้งค่า"}</span></div><div class="card-body"><p class="small muted">ก่อนรับข้อมูลจริง ต้องมีนโยบายและฐานการเก็บที่ผู้รับผิดชอบอนุมัติ พร้อมระยะเก็บ ผู้ติดต่อ และหลักฐานความยินยอมในกรณีที่ใช้ฐานนี้</p>${meta.user.role === "admin" ? `<div class="below">${btn("บันทึกนโยบายฉบับใหม่", "add-policy", "lock")}</div>` : ""}<div class="notice below">แบบประเมินและเกณฑ์จบยังไม่เปิดใช้งาน · ไม่สร้างคะแนนหรือคำแนะนำรักษา</div></div></section><section class="card"><div class="card-head"><h2>อัตลักษณ์โครงการ</h2></div><div class="card-body"><div class="brand"><img src="./assets/logo.png" alt="โลโก้ต้นฉบับองครักษ์โมเดล"></div><p class="small muted">ใช้ไฟล์ logo ONG-M-2-01.png ต้นฉบับ คงสัดส่วน<br>เวลาในระบบ: Asia/Bangkok · เลขสมาชิกถาวรตามปีงบแรกเข้า</p></div></section></div>${
      meta.user.role === "admin"
        ? `<section class="card below"><div class="card-head"><h2>บัญชีเจ้าหน้าที่และขอบเขตสิทธิ์</h2>${btn("เพิ่มบัญชี", "add-user", "plus", "sm")}</div><div class="table-wrap"><table><thead><tr><th>เจ้าหน้าที่</th><th>บทบาท</th><th>สิทธิ์เพิ่มเติม</th><th>ขอบเขต</th><th></th></tr></thead><tbody>${users.map((u) => `<tr><td>${esc(u.display_name)}<div class="small muted">${esc(u.username)} ${u.active ? "" : "· ระงับแล้ว"}</div></td><td>${{ admin: "ผู้ดูแลระบบ", manager: "ผู้จัดการ", staff: "เจ้าหน้าที่" }[u.role]}</td><td>${esc(u.permissions.join(", ") || "ไม่มี")}</td><td>${u.role === "admin" ? "ทุกโครงการ" : u.assignments.map((a) => esc(a.project_id ? meta.projects.find((p) => p.id === a.project_id)?.name : meta.cohorts.find((c) => c.id === a.cohort_id)?.name)).join(", ") || "ยังไม่มอบหมาย"}</td><td>${u.active && u.id !== meta.user.id ? btn("ระงับ", "disable-user", "", "sm danger", `data-id="${u.id}"`) : ""}</td></tr>`).join("")}</tbody></table></div></section><section class="card below"><div class="card-head"><h2>ประวัติการดำเนินการ</h2><span class="small muted">300 รายการล่าสุด</span></div><div class="table-wrap"><table><thead><tr><th>เวลา</th><th>เจ้าหน้าที่</th><th>การดำเนินการ</th><th>รายการ</th><th>เหตุผล</th></tr></thead><tbody>${audit
            .slice(0, 40)
            .map(
              (a) =>
                `<tr><td>${fmtDate(a.occurred_at)} ${fmtTime(a.occurred_at)}</td><td>${esc(a.actor_name || "ระบบ")}</td><td>${esc(a.action)}</td><td>${esc(a.resource_type)} #${esc(a.resource_id)}</td><td>${esc(a.reason || "—")}</td></tr>`,
            )
            .join(
              "",
            )}</tbody></table></div></section>${requests.length ? `<section class="card below"><div class="card-head"><h2>คำขอถอนความยินยอมที่รอตรวจสอบ</h2></div><div class="card-body">${requests.map((r) => `<div class="list-row">สมาชิก #${r.member_id} · ${esc(r.request_type)}<span>${fmtDate(r.created_at)} · ${esc(r.status)}</span></div>`).join("")}<p class="small muted below">ผู้รับผิดชอบต้องทบทวนฐานการเก็บและนโยบายก่อนจัดการข้อมูลและสำรอง</p></div></section>` : ""}`
        : ""
    }`
  );
}

function memberForm(m = {}) {
  return `<div class="form-grid">${field("prefix", "คำนำหน้า", m.prefix || "")}${field("preferred_name", "ชื่อเรียก", m.preferred_name || "")}${field("first_name", "ชื่อ *", m.first_name || "", "text", 'required maxlength="100"')}${field("last_name", "นามสกุล", m.last_name || "", "text", 'maxlength="100"')}<label class="check-label span2"><input name="no_last_name" type="checkbox" ${m.no_last_name ? "checked" : ""}> ยืนยันว่าไม่มีนามสกุล</label>${select(
    "birth_precision",
    "ข้อมูลวันเกิด",
    [
      ["unknown", "ไม่ทราบ"],
      ["exact", "ทราบวันเกิดแน่นอน"],
      ["year_only", "ทราบปีเกิดเท่านั้น"],
      ["age_reported", "ทราบอายุที่แจ้ง"],
    ],
    m.birth_precision || "unknown",
  )}${select(
    "sex",
    "เพศ (ไม่บังคับ)",
    [
      ["", "ยังไม่ระบุ"],
      ["female", "หญิง"],
      ["male", "ชาย"],
      ["other", "อื่น ๆ"],
      ["unknown", "ไม่ทราบ"],
      ["declined", "ไม่ประสงค์ให้ข้อมูล"],
    ],
    m.sex || "",
  )}<div id="birth-fields" class="form-grid span2">${birthFields(m.birth_precision || "unknown", m)}</div>${field("village", "หมู่บ้าน", m.village || "")}${field("phone", "เบอร์ติดต่อ", m.phone || "", "tel", 'maxlength="40"')}${field("contact_owner", "เจ้าของเบอร์ติดต่อ", m.contact_owner || "")}${field("emergency_contact", "ผู้ติดต่อฉุกเฉิน / ความสัมพันธ์ / เบอร์", m.emergency_contact || "")}${textarea("address", "ที่อยู่", m.address || "")}${textarea("background", "ความสนใจ ทักษะเดิม และเป้าหมายเรียนรู้", m.background || "")}</div>`;
}
function birthFields(type, m = {}) {
  if (type === "exact")
    return field(
      "birth_date",
      "วันเกิด (ค.ศ.)",
      m.birth_date || "",
      "date",
      "required",
    );
  if (type === "year_only")
    return field(
      "birth_year_be",
      "ปีเกิด พ.ศ.",
      m.birth_year_be || "",
      "number",
      'required min="2300" max="2999"',
    );
  if (type === "age_reported")
    return (
      field(
        "reported_age",
        "อายุที่แจ้ง",
        m.reported_age ?? "",
        "number",
        'required min="0" max="130"',
      ) +
      field(
        "age_reported_on",
        "วันที่แจ้งอายุ",
        m.age_reported_on || today(),
        "date",
        "required",
      )
    );
  return '<p class="small muted">จะเก็บสถานะไม่ทราบ โดยไม่สร้างวันเกิดสมมติ</p>';
}
function parseMember(d, form) {
  return {
    ...d,
    no_last_name: form.elements.no_last_name.checked,
    reported_age: d.reported_age ? Number(d.reported_age) : undefined,
    birth_year_be: d.birth_year_be ? Number(d.birth_year_be) : undefined,
  };
}
function addMember() {
  const year = state.meta.projects.find(
    (p) => p.id === state.project,
  )?.fiscal_year;
  showDialog(
    "เพิ่มสมาชิกใหม่",
    `<div class="notice blue">ปีงบประมาณ ${year} · ระบบออกเลข ${String(year).slice(-2)}-NNN อัตโนมัติ และสมัครเข้ารุ่นที่เลือก</div>${memberForm()}<div id="duplicate-warning"></div>`,
    async (d, f, key) => {
      try {
        const data = await api("/members", {
          method: "POST",
          body: {
            ...parseMember(d, f),
            project_id: state.project,
            cohort_id: state.cohort,
          },
          key,
        });
        toast(`สร้างสมาชิก ${data.member_number} เรียบร้อย`);
        return true;
      } catch (e) {
        if (e.code === "DUPLICATE_CANDIDATE") {
          $("#duplicate-warning").innerHTML =
            `<div class="notice amber below">พบคนชื่อใกล้เคียง: ${e.details.candidates.map((c) => `${esc(c.member_number)} ${esc(c.first_name)} ${esc(c.last_name)} (${esc(c.village || "ไม่ทราบหมู่บ้าน")})`).join(" / ")}<p>หากเป็นคนเดิม ให้ยกเลิกแล้วสมัครสมาชิกเดิมเข้ารุ่น หากเป็นคนละคน ระบุเหตุผล</p></div>${textarea("duplicate_reason", "เหตุผลยืนยันว่าเป็นคนละคน", "", "required")}`;
        }
        throw e;
      }
    },
  );
}
async function memberDetail(id) {
  const m = await api(`/members/${id}`);
  state.detailMember = m;
  showDialog(
    "ประวัติสมาชิก",
    `<div class="profile-title"><div class="avatar">${esc(m.member_number.split("-")[1])}</div><div><h3>${esc(m.first_name)} ${esc(m.last_name)}</h3><span class="number">${esc(m.member_number)}</span></div></div><div class="details"><div><div class="detail-label">ปีงบแรกเข้า</div>${m.fiscal_year}</div><div><div class="detail-label">หมู่บ้าน</div>${esc(m.village || "ยังไม่ระบุ")}</div><div><div class="detail-label">ข้อมูลอายุ / วันเกิด</div>${m.birth_precision === "exact" ? fmtDate(m.birth_date) : m.birth_precision === "year_only" ? `เกิดปี พ.ศ. ${m.birth_year_be}` : m.birth_precision === "age_reported" ? `${m.reported_age} ปี ณ ${fmtDate(m.age_reported_on)}` : "ไม่ทราบ"}</div><div><div class="detail-label">ช่องทางติดต่อ</div>${esc(m.phone || "ยังไม่ระบุ")} ${esc(m.contact_owner || "")}</div><div><div class="detail-label">ผู้ติดต่อฉุกเฉิน</div>${esc(m.emergency_contact || "ยังไม่ระบุ")}</div><div><div class="detail-label">วันที่สร้างทะเบียน</div>${fmtDate(m.created_at)} ${fmtTime(m.created_at)}</div></div><div class="actions">${btn("แก้ไขข้อมูล", "edit-member", "edit", "", `data-id="${m.id}"`)}${allowed("health.read") ? btn("ข้อมูลสุขภาวะ", "member-health", "heart", "", `data-id="${m.id}"`) : ""}</div><div class="separator"></div><h3>การสมัครรุ่น</h3>${m.enrollments.map((e) => `<div class="list-row"><div>${esc(e.cohort_name)} · ปี ${e.fiscal_year}<div class="small muted">สมัคร ${fmtDate(e.enrolled_at)} · มีผล ${fmtDate(e.effective_from)}</div></div><div class="actions">${pill(e.status)}${btn("ปรับสถานะ", "change-enrollment", "edit", "sm", `data-id="${e.id}"`)}</div></div>`).join("")}<div class="separator"></div><h3>ประวัติการเข้าเรียน</h3>${
      m.attendance
        .slice(0, 20)
        .map(
          (a) =>
            `<div class="list-row"><div>${esc(a.title)}<div class="small muted">${fmtDate(a.scheduled_start)} · เข้าร่วม ${fmtTime(a.event_at)} · บันทึก ${fmtDate(a.recorded_at)}</div></div>${pill(a.status)}</div>`,
        )
        .join("") ||
      '<p class="small muted below">ยังไม่มีประวัติการเข้าเรียน</p>'
    }<div class="notice below">ยังไม่กำหนดเกณฑ์จบหลักสูตร</div>`,
  );
}
function editMember() {
  const m = state.detailMember;
  showDialog(
    "แก้ไขข้อมูลสมาชิก",
    memberForm(m) +
      select(
        "status",
        "สถานะทะเบียน",
        [
          ["active", "ใช้งาน"],
          ["inactive", "ยุติการใช้งาน"],
          ["deceased", "เสียชีวิต"],
        ],
        m.status,
      ) +
      textarea("reason", "เหตุผลการแก้ไข", "", "required"),
    async (d, f, key) => {
      await api(`/members/${m.id}`, {
        method: "PATCH",
        body: { ...parseMember(d, f), version: m.version },
        key,
      });
      toast("บันทึกข้อมูลสมาชิกแล้ว");
      return true;
    },
  );
}
async function enrollExisting() {
  const data = await api("/members");
  showDialog(
    "สมัครสมาชิกเดิมเข้ารุ่น",
    `<div class="notice blue">ใช้เลขสมาชิกเดิมถาวร · เลือกบุคคลจากทะเบียนที่มีสิทธิ์เข้าถึง</div>${select(
      "member_id",
      "เลือกสมาชิก",
      data.items.map((m) => [
        m.id,
        `${m.member_number} · ${m.first_name} ${m.last_name || ""}`,
      ]),
    )}${field("effective_from", "วันที่เริ่มมีสิทธิ์เรียน", today(), "date", "required")}${textarea("reason", "เหตุผล (บังคับเมื่อมีผลย้อนหลัง)")}`,
    async (d, f, key) => {
      const result = await api(`/cohorts/${state.cohort}/enrollments`, {
        method: "POST",
        body: {
          member_id: Number(d.member_id),
          effective_from: new Date(
            d.effective_from + "T00:00:00+07:00",
          ).toISOString(),
          reason: d.reason,
        },
        key,
      });
      toast(
        result.already_enrolled
          ? "สมาชิกนี้สมัครรุ่นแล้ว"
          : "สมัครเข้ารุ่นแล้ว",
      );
      return true;
    },
  );
}
function changeEnrollment(id) {
  const e = state.detailMember.enrollments.find((e) => e.id === Number(id));
  showDialog(
    "ปรับสถานะการสมัคร",
    select(
      "status",
      "สถานะ",
      [
        ["active", "กลับเข้าร่วม"],
        ["withdrawn", "ถอนตัว"],
        ["cancelled", "ยกเลิกการสมัคร (ยังไม่เคยเข้าเรียน)"],
      ],
      e.status,
    ) +
      field(
        "effective_at",
        "วันเวลาที่มีผล",
        "",
        "datetime-local",
        "required",
      ) +
      textarea("reason", "เหตุผล", "", "required"),
    async (d, f, key) => {
      await api(`/enrollments/${e.id}`, {
        method: "PATCH",
        body: {
          ...d,
          effective_at: new Date(d.effective_at + ":00+07:00").toISOString(),
          version: e.version,
        },
        key,
      });
      toast("บันทึกสถานะพร้อมประวัติแล้ว");
      return true;
    },
  );
}
function checkMember(id) {
  const e = state.pageData.items.find((e) => e.id === Number(id)),
    s = state.pageData.session;
  const live = fmtDate(s.scheduled_start) === fmtDate(new Date());
  showDialog(
    "ยืนยันการเช็กชื่อ",
    `<div class="profile-title"><div class="avatar">${icon("users")}</div><div><h3>${esc(e.first_name)} ${esc(e.last_name)}</h3><span class="number">${esc(e.member_number)}</span></div></div><div class="notice blue below">${esc(state.pageData.course.title)} · ${fmtDate(s.scheduled_start)}<br>ระบบบันทึกเวลาจากเซิร์ฟเวอร์เมื่อเลือกเช็กชื่อขณะนี้</div>${select("source", "วิธีบันทึก", [["live", "เช็กชื่อขณะนี้"], ...(manager() || allowed("attendance.correct") ? [["manual", "บันทึกย้อนหลัง"]] : [])], live ? "live" : "manual")}<div id="manual-fields" class="${live ? "hidden" : ""}">${field("event_at", "เวลาเข้าร่วมจริง (เว้นว่างหากไม่ทราบ)", "", "datetime-local")}${textarea("manual_reason", "เหตุผลบันทึกย้อนหลัง")}</div>`,
    async (d, f, key) => {
      const result = await api(`/sessions/${s.id}/check-ins`, {
        method: "POST",
        body: {
          enrollment_id: e.id,
          source: d.source,
          ...(d.source === "manual"
            ? {
                event_at: d.event_at
                  ? new Date(d.event_at + ":00+07:00").toISOString()
                  : null,
                manual_reason: d.manual_reason,
              }
            : {}),
        },
        key,
      });
      toast(
        result.already_registered
          ? "บันทึกไว้แล้ว เวลาเดิมไม่เปลี่ยน"
          : "เช็กชื่อสำเร็จ · " + fmtTime(result.event_at),
      );
      return true;
    },
    "ยืนยันเช็กชื่อ",
  );
}
function correction(id) {
  const a = state.pageData.items.find(
    (e) => e.attendance?.id === Number(id),
  ).attendance;
  showDialog(
    "แก้ไขการเข้าเรียน",
    `<div class="notice amber">เก็บข้อมูลเดิมและเหตุผลในประวัติ · หากมีคนอื่นแก้ไขก่อน ระบบจะให้โหลดข้อมูลล่าสุด</div>${select(
      "status",
      "สถานะ",
      ["present", "absent", "excused", "void"].map((k) => [k, statusNames[k]]),
      a.status,
    )}${field("event_at", "เวลาเข้าร่วมจริง (ว่าง = ไม่ทราบ)", a.event_at ? new Date(new Date(a.event_at).getTime() + 7 * 3600000).toISOString().slice(0, 16) : "", "datetime-local")}${textarea("reason", "เหตุผลการแก้ไข", "", "required")}`,
    async (d, f, key) => {
      await api(`/attendance/${a.id}`, {
        method: "PATCH",
        body: {
          ...d,
          event_at: d.event_at
            ? new Date(d.event_at + ":00+07:00").toISOString()
            : null,
          version: a.version,
        },
        key,
      });
      toast("แก้ไขและเก็บประวัติแล้ว");
      return true;
    },
  );
}
function closeSession() {
  const d = state.pageData,
    missing = d.items.filter((e) => !e.attendance);
  showDialog(
    "ตรวจรายชื่อก่อนปิดครั้งเรียน",
    `<div class="notice amber">ยังไม่บันทึก ${d.counts.unrecorded} คน · เลือกเฉพาะคนที่ตรวจยืนยันว่าขาดแล้ว ช่องที่ไม่เลือกจะคงเป็น “ยังไม่บันทึก”</div>${missing.map((e) => `<label class="check-label"><input type="checkbox" name="absent" value="${e.id}">${esc(e.member_number)} · ${esc(e.first_name)} ${esc(e.last_name)} — ขาด</label>`).join("")}${textarea("reason", "เหตุผล / บันทึกการตรวจรายชื่อ", "", "required")}`,
    async (b, f, key) => {
      await api(`/sessions/${d.session.id}/close`, {
        method: "POST",
        body: {
          version: d.session.version,
          reason: b.reason,
          confirmed_absences: [
            ...f.querySelectorAll('[name="absent"]:checked'),
          ].map((x) => ({ enrollment_id: Number(x.value), status: "absent" })),
        },
        key,
      });
      toast("ปิดครั้งเรียนแล้ว");
      return true;
    },
    "ยืนยันปิดครั้งเรียน",
  );
}
function courseForm(c = {}) {
  return `<div class="form-grid">${field("sequence_no", "ลำดับวิชา", c.sequence_no ?? (state.pageData.courses?.length || 0) + 1, "number", 'required min="1"')}${select("domain", "มิติสุขภาวะ", Object.entries(domains), c.domain || "physical")}${textarea("title", "ชื่อรายวิชา", c.title || "", 'required maxlength="200"')}${field("faculty", "คณะผู้สอน", c.faculty || "")}${textarea("instructors", "วิทยากร (หลายคนได้)", c.instructors || "")}${textarea("objectives", "วัตถุประสงค์", c.objectives || "")}${textarea("methods", "วิธีเรียนรู้", c.methods || "")}${textarea("materials", "สิ่งที่ต้องเตรียม", c.materials || "")}${textarea("review_note", "หมายเหตุที่ต้องตรวจทาน", c.review_note || "")}${select(
    "status",
    "สถานะ",
    [
      ["draft", "ร่าง"],
      ["ready", "ตรวจทานแล้ว / พร้อมใช้"],
    ],
    c.status || "draft",
  )}</div><p class="small muted">รายวิชาที่พร้อมใช้จะแสดงชื่อวิชา กำหนดการ สถานที่ และผลการเข้าร่วมแบบสรุปบนแดชบอร์ดสาธารณะ ส่วนรายวิชาร่างจะยังไม่แสดง</p>`;
}
function addCourse(c = null) {
  showDialog(
    c ? "แก้ไขรายวิชา" : "เพิ่มรายวิชา",
    courseForm(c || {}) +
      (c ? textarea("reason", "เหตุผลการแก้ไข", "", "required") : ""),
    async (d, f, key) => {
      await api(c ? `/courses/${c.id}` : `/cohorts/${state.cohort}/courses`, {
        method: c ? "PATCH" : "POST",
        body: {
          ...d,
          sequence_no: Number(d.sequence_no),
          ...(c ? { version: c.version } : {}),
        },
        key,
      });
      toast("บันทึกรายวิชาแล้ว");
      return true;
    },
  );
}
async function courseDetail(id) {
  const c = state.pageData.courses.find((c) => c.id === Number(id)),
    sessions = state.pageData.sessions.filter((s) => s.course_id === c.id);
  state.detailCourse = c;
  const activities = await Promise.all(
    sessions.map((s) => api(`/sessions/${s.id}/subactivities`)),
  );
  showDialog(
    "รายละเอียดรายวิชา",
    `<span class="pill blue">${domains[c.domain]}</span><h3 class="below">${esc(c.title)}</h3><div class="details"><div><div class="detail-label">คณะผู้สอน</div>${esc(c.faculty || "รอระบุ")}</div><div><div class="detail-label">วิทยากร</div>${esc(c.instructors || "รอระบุ")}</div></div><p class="small muted">${esc(c.objectives || "ยังไม่มีรายละเอียดวัตถุประสงค์")}</p>${c.review_note ? `<div class="notice amber below">${esc(c.review_note)}</div>` : ""}<div class="actions below">${manager() || allowed("course.write") ? btn("แก้ไขรายวิชา", "edit-course", "edit") + btn("เพิ่มครั้งจัดเรียน", "add-session", "plus", "primary") : ""}</div><div class="separator"></div><h3>ตารางเรียนและกิจกรรมย่อย</h3>${sessions.map((s, i) => `<div class="list-row"><div>${fmtDate(s.scheduled_start)} · ${fmtTime(s.scheduled_start)}${s.type === "makeup" ? " · ชดเชย" : ""}<div class="small muted">${esc(s.location)}</div></div>${pill(s.status)}</div><div class="small muted">${activities[i].map((a) => `<p>• ${esc(a.title)} · ${esc(a.lead_name || "รอระบุผู้รับผิดชอบ")}</p>`).join("") || "ยังไม่มีกิจกรรมย่อย"}</div>${manager() || allowed("course.write") ? `<div class="actions below">${btn("เพิ่มกิจกรรมย่อย", "add-subactivity", "plus", "sm", `data-id="${s.id}"`)}${s.status === "planned" ? btn("เลื่อนกำหนด", "edit-session", "calendar", "sm", `data-id="${s.id}"`) : ""}${manager() && s.status !== "cancelled" ? btn("ยกเลิกครั้งเรียน", "cancel-session", "", "sm danger", `data-id="${s.id}"`) : ""}</div>` : ""}`).join("") || '<p class="small muted below">ยังไม่มีครั้งจัดเรียน</p>'}`,
  );
}
function sessionForm(s = null) {
  const c = state.detailCourse,
    local = (v) =>
      v
        ? new Date(new Date(v).getTime() + 7 * 3600000)
            .toISOString()
            .slice(0, 16)
        : "";
  showDialog(
    s ? "เลื่อนกำหนดการ" : "เพิ่มครั้งจัดเรียน",
    `<div class="notice blue">${esc(c.title)} · เวลาประเทศไทย</div><div class="form-grid">${field("scheduled_start", "วันเวลาเริ่ม (ค.ศ.)", local(s?.scheduled_start), "datetime-local", "required")}${field("scheduled_end", "วันเวลาสิ้นสุด (ค.ศ.)", local(s?.scheduled_end), "datetime-local", "required")}${field("location", "สถานที่", s?.location || "", "text", "required")}${select(
      "type",
      "ประเภท",
      [
        ["regular", "ปกติ"],
        ["makeup", "ชดเชย"],
      ],
      s?.type || "regular",
    )}${select("makeup_for_id", "อ้างอิงครั้งเดิม (เฉพาะชดเชย)", [["", "ไม่ใช่ครั้งชดเชย"], ...state.pageData.sessions.filter((x) => x.course_id === c.id).map((x) => [x.id, fmtDate(x.scheduled_start)])], s?.makeup_for_id || "")}${s ? textarea("reason", "เหตุผลการเลื่อน", "", "required") : ""}</div>`,
    async (d, f, key) => {
      await api(s ? `/sessions/${s.id}` : `/courses/${c.id}/sessions`, {
        method: s ? "PATCH" : "POST",
        body: {
          ...d,
          scheduled_start: new Date(
            d.scheduled_start + ":00+07:00",
          ).toISOString(),
          scheduled_end: new Date(d.scheduled_end + ":00+07:00").toISOString(),
          makeup_for_id: d.makeup_for_id ? Number(d.makeup_for_id) : null,
          ...(s ? { version: s.version } : {}),
        },
        key,
      });
      toast("บันทึกตารางเรียนแล้ว");
      return true;
    },
  );
}
async function expenseForm(allocation = false) {
  const cohorts = state.meta.cohorts.filter(
      (c) => c.project_id === state.project,
    ),
    courses = (
      await Promise.all(cohorts.map((c) => api(`/cohorts/${c.id}/courses`)))
    ).flat(),
    sessions = (
      await Promise.all(cohorts.map((c) => api(`/sessions?cohort_id=${c.id}`)))
    ).flat(),
    activities = (
      await Promise.all(
        sessions.map(async (s) =>
          (await api(`/sessions/${s.id}/subactivities`)).map((a) => ({
            ...a,
            course_id: s.course_id,
          })),
        ),
      )
    ).flat();
  const options = [
    ["central:", "ส่วนกลางโครงการ"],
    ...courses.map((c) => [
      `course:${c.id}`,
      `วิชา ${c.sequence_no} · ${c.title}`,
    ]),
    ...activities.map((a) => [
      `subactivity:${a.id}`,
      `กิจกรรมย่อย · ${a.title}`,
    ]),
  ];
  showDialog(
    allocation ? "จัดสรรงบภายในโครงการ" : "เพิ่มค่าใช้จ่าย",
    `<div class="notice blue">${allocation ? "งบย่อยเป็นส่วนของงบวิชา จะไม่นับรวมซ้ำกับงบแม่" : "บันทึกเป็นร่างก่อน ต้องยืนยันรายการจึงรวมยอดใช้จ่ายจริง"}</div><div class="form-grid span2">${select("target", "ตำแหน่งรายการ", options)}${field("amount", "จำนวนเงิน (บาท)", "", "number", `required min="${allocation ? "0" : "0.01"}" step="0.01"`)}${allocation ? textarea("reason", "เหตุผลการจัดสรร / ปรับวงเงิน", "", "required") : field("spent_on", "วันที่ใช้จ่าย", today(), "date", "required") + field("category", "หมวดรายจ่าย", "", "text", "required") + textarea("description", "รายละเอียด", "", "required") + field("evidence_ref", "เลขอ้างอิงหลักฐาน (ไฟล์จัดเก็บแยกตามสิทธิ์)")}</div>`,
    async (d, f, key) => {
      const [scope, sid] = d.target.split(":"),
        id = Number(sid);
      const body = {
        project_id: state.project,
        scope,
        amount_satang: toSatang(d.amount),
        ...(scope === "course"
          ? { course_id: id }
          : scope === "subactivity"
            ? { subactivity_id: id }
            : {}),
        ...(allocation
          ? { reason: d.reason }
          : {
              category: d.category,
              spent_on: d.spent_on,
              description: d.description,
              evidence_ref: d.evidence_ref,
            }),
      };
      if (allocation) {
        const existing = state.pageData.allocations.find(
          (a) =>
            a.scope === scope &&
            (scope === "central" ||
              (scope === "course"
                ? a.course_id === id
                : a.subactivity_id === id)),
        );
        if (existing) body.version = existing.version;
      }
      await api(allocation ? "/budget-allocations" : "/expenses", {
        method: "POST",
        body,
        key,
      });
      toast(allocation ? "จัดสรรงบแล้ว" : "บันทึกร่างค่าใช้จ่ายแล้ว");
      return true;
    },
  );
}
function addHealth() {
  const policies = state.pageData.policies;
  showDialog(
    "บันทึกประวัติสุขภาพใหม่",
    `<div class="notice blue">บันทึกเป็นชุดข้อมูลใหม่ เก็บประวัติเดิมไว้ · ข้อมูลที่ได้รับแจ้ง ไม่ใช่การวินิจฉัย</div><div class="form-grid">${field("recorded_on", "วันที่ได้รับข้อมูล", today(), "date", "required")}${select("source_type", "แหล่งข้อมูล", Object.entries(sources))}${select(
      "policy_id",
      "นโยบาย / ฐานการเก็บ",
      policies.map((p) => [p.id, p.version + " · " + p.purpose]),
    )}${field("source_note", "หมายเหตุแหล่งข้อมูล")}${Object.entries(
      healthNames,
    )
      .map(
        ([key, label]) =>
          `<div class="topic-input span2">${select("topic_" + key, label, Object.entries(healthStates))}${field("detail_" + key, "รายละเอียด (เมื่อมีข้อมูล)", "", "text", 'maxlength="2500"')}</div>`,
      )
      .join("")}</div>`,
    async (d, f, key) => {
      await api(`/members/${state.healthMember}/health-snapshots`, {
        method: "POST",
        body: {
          recorded_on: d.recorded_on,
          source_type: d.source_type,
          source_note: d.source_note,
          policy_id: Number(d.policy_id),
          topics: Object.keys(healthNames).map((topic) => ({
            topic,
            response_state: d["topic_" + topic],
            detail: d["detail_" + topic],
          })),
        },
        key,
      });
      toast("เพิ่มชุดข้อมูลสุขภาพแล้ว");
      return true;
    },
  );
}
function consentDialog() {
  const { policies, consents } = state.pageData;
  showDialog(
    "ฐานการเก็บและความยินยอม",
    `<div class="notice amber">บันทึกจากหลักฐานตามกระบวนการที่มหาวิทยาลัยกำหนด การกรอกของเจ้าหน้าที่ไม่ใช่การให้ความยินยอมแทนสมาชิก</div>${consents.map((c) => `<div class="list-row"><span>นโยบาย #${c.policy_id} · ${c.status === "active" ? "ยังมีผล" : "ถอนแล้ว"}</span>${c.status === "active" ? btn("ถอนความยินยอม", "withdraw-consent", "", "sm danger", `data-id="${c.id}"`) : ""}</div>`).join("")}<div class="form-grid below">${select(
      "policy_id",
      "นโยบาย",
      policies.map((p) => [p.id, p.version + " · " + p.purpose]),
    )}${field("given_at", "วันเวลาให้ความยินยอม", "", "datetime-local", "required")}${field("capture_method", "วิธีเก็บตามกระบวนการที่อนุมัติ", "", "text", "required")}${field("evidence_ref", "เลขอ้างอิงหลักฐาน", "", "text", "required")}${field("representative_name", "ชื่อผู้แทน (ถ้ามี)")}${field("authority_basis", "ฐานอำนาจของผู้แทน (ถ้ามี)")}</div>`,
    allowed("health.write")
      ? async (d, f, key) => {
          await api(`/members/${state.healthMember}/consents`, {
            method: "POST",
            body: {
              ...d,
              policy_id: Number(d.policy_id),
              given_at: new Date(d.given_at + ":00+07:00").toISOString(),
            },
            key,
          });
          toast("บันทึกหลักฐานความยินยอมแล้ว");
          return true;
        }
      : null,
    "บันทึกความยินยอมจากหลักฐาน",
  );
}
function addProject(edit = false) {
  const p = edit ? state.meta.projects.find((p) => p.id === state.project) : {};
  showDialog(
    edit ? "แก้ไขโครงการและวงเงิน" : "เพิ่มโครงการรายปี",
    `<div class="form-grid">${edit ? "" : field("fiscal_year", "ปีงบประมาณ พ.ศ.", "", "number", 'required min="2400" max="2999"', "เลือกปีโครงการอย่างชัดเจน ไม่อิงวันที่เครื่อง")}${field("name", "ชื่อโครงการ", p.name || "", "text", "required")}${field("owner", "ผู้รับผิดชอบ", p.owner || "")}${field("budget", "วงเงินโครงการ (บาท)", moneyInput(p.budget_satang), "number", 'min="0" step="0.01"', "ว่าง = ยังไม่กำหนด แตกต่างจาก 0 บาท")}${select(
      "overspend_policy",
      "เมื่อค่าใช้จ่ายเกินวงเงิน",
      [
        ["block", "ไม่อนุญาตให้ยืนยัน"],
        ["reason", "อนุญาตพร้อมเหตุผล"],
      ],
      p.overspend_policy || "block",
    )}${
      edit
        ? select(
            "status",
            "สถานะ",
            [
              ["draft", "ร่าง"],
              ["active", "ดำเนินการ"],
              ["closed", "ปิด"],
            ],
            p.status,
          ) + textarea("reason", "เหตุผลการแก้ไข", "", "required")
        : ""
    }</div>`,
    async (d, f, key) => {
      const result = await api(edit ? `/projects/${p.id}` : "/projects", {
        method: edit ? "PATCH" : "POST",
        body: {
          name: d.name,
          owner: d.owner,
          budget_satang: toSatang(d.budget),
          overspend_policy: d.overspend_policy,
          ...(edit
            ? { status: d.status, reason: d.reason, version: p.version }
            : { fiscal_year: Number(d.fiscal_year) }),
        },
        key,
      });
      state.project = result.id;
      toast("บันทึกโครงการแล้ว");
      await loadMeta();
      return true;
    },
  );
}
function addCohort() {
  showDialog(
    "เพิ่มรุ่นเรียน",
    `<div class="form-grid">${field("name", "ชื่อรุ่น", "", "text", "required")}${select(
      "area_id",
      "ตำบล",
      state.meta.areas.map((a) => [a.id, a.name]),
    )}${field("start_date", "วันเริ่ม", "", "date")}${field("end_date", "วันสิ้นสุด", "", "date")}${field("capacity", "จำนวนเป้าหมาย", "", "number", 'min="1"')}${field("curriculum_version", "รุ่นของหลักสูตร")}</div>`,
    async (d, f, key) => {
      const c = await api("/cohorts", {
        method: "POST",
        body: {
          ...d,
          project_id: state.project,
          area_id: Number(d.area_id),
          capacity: d.capacity ? Number(d.capacity) : null,
        },
        key,
      });
      state.cohort = c.id;
      await loadMeta();
      toast("เพิ่มรุ่นแล้ว");
      return true;
    },
  );
}
function addPolicy() {
  showDialog(
    "บันทึกนโยบายฉบับใหม่",
    `<div class="notice amber">กรอกตามเอกสารที่ผู้รับผิดชอบมหาวิทยาลัยอนุมัติเท่านั้น การบันทึกนี้ไม่ได้เป็นการรับรองฐานกฎหมาย</div><div class="form-grid">${field("version", "เลขฉบับนโยบาย", "", "text", "required")}${field("purpose", "วัตถุประสงค์การใช้ข้อมูลสุขภาพ", "", "text", "required")}${select(
      "basis_type",
      "ฐานการเก็บ",
      [
        ["consent", "ความยินยอมพร้อมหลักฐาน"],
        ["other", "ฐานอื่นตามเอกสารที่อนุมัติ"],
      ],
    )}${field("authority_reference", "อ้างอิงเอกสารอนุมัติ / ฐานการเก็บ", "", "text", "required")}${textarea("retention_rule", "ระยะเก็บและการทำลายข้อมูล", "", "required")}${field("contact", "ผู้ติดต่อ / ช่องทางใช้สิทธิ", "", "text", "required")}${field("approved_by", "ผู้อนุมัตินโยบาย", "", "text", "required")}${field("valid_from", "วันที่เริ่มใช้", "", "date", "required")}${field("valid_to", "วันที่สิ้นสุด (ถ้ามี)", "", "date")}</div>`,
    async (d, f, key) => {
      await api("/privacy-policies", { method: "POST", body: d, key });
      await loadMeta();
      toast("บันทึกนโยบายแล้ว");
      return true;
    },
  );
}
function addUser() {
  showDialog(
    "เพิ่มบัญชีเจ้าหน้าที่",
    `<div class="form-grid">${field("username", "ชื่อบัญชี", "", "text", 'required autocomplete="off"')}${field("display_name", "ชื่อเจ้าหน้าที่", "", "text", "required")}${field("password", "รหัสผ่านเริ่มต้น (อย่างน้อย 12 ตัว)", "", "password", 'required minlength="12" autocomplete="new-password"')}${select(
      "role",
      "บทบาท",
      [
        ["staff", "เจ้าหน้าที่"],
        ["manager", "ผู้จัดการโครงการ"],
        ["admin", "ผู้ดูแลระบบทุกโครงการ"],
      ],
    )}${select("scope", "ขอบเขตที่มอบหมาย", [["", "ยังไม่มอบหมาย"], ...state.meta.projects.map((p) => ["project:" + p.id, "โครงการปี " + p.fiscal_year]), ...state.meta.cohorts.map((c) => ["cohort:" + c.id, "รุ่น " + c.name])])}<div class="span2"><p class="small muted">สิทธิ์สุขภาพต้องมอบหมายเพิ่ม แม้เป็นผู้ดูแลระบบ</p>${[
      ["report.export", "ส่งออกรายงานทั่วไป"],
      ["attendance.correct", "แก้ไขการเข้าเรียนย้อนหลัง"],
      ["course.write", "จัดการรายวิชาและตาราง"],
      ["health.read", "อ่านข้อมูลสุขภาพ"],
      ["health.write", "บันทึกข้อมูลสุขภาพ"],
      ["health.export", "ส่งออกสุขภาพระบุตัวบุคคล"],
    ]
      .map(
        ([k, n]) =>
          `<label class="check-label"><input type="checkbox" name="permission" value="${k}">${n}</label>`,
      )
      .join("")}</div></div>`,
    async (d, f, key) => {
      const [type, id] = d.scope.split(":");
      await api("/users", {
        method: "POST",
        body: {
          username: d.username,
          display_name: d.display_name,
          password: d.password,
          role: d.role,
          permissions: [
            ...f.querySelectorAll('[name="permission"]:checked'),
          ].map((x) => x.value),
          assignments: id ? [{ [type + "_id"]: Number(id) }] : [],
        },
        key,
      });
      toast("เพิ่มบัญชีแล้ว");
      return true;
    },
  );
}
function reasonDialog(title, notice, fn) {
  showDialog(
    title,
    `<div class="notice">${esc(notice)}</div>${textarea("reason", "เหตุผล", "", "required")}`,
    async (d, f, key) => {
      await fn(d.reason, key);
      toast("บันทึกเรียบร้อยแล้ว");
      return true;
    },
  );
}
async function download(response, filename) {
  const blob = await response.blob(),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.addEventListener("submit", async (e) => {
  const form = e.target;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(form));
  if (form.id === "activity-filter") {
    await submitActivityDocument(form, d, e.submitter?.value || "preview");
    return;
  }
  if (form.id === "login-form") {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await api("/auth/login", { method: "POST", body: d });
      if (!form.isConnected || state.mode!=="login") return;
      csrf = result.csrf_token;
      await loadMeta(result.metadata);
      await render();
    } catch (err) {
      if ($("#login-error")) {$("#login-error").textContent = err.message;
      $("#login-error").classList.remove("hidden");}
    } finally {
      button.disabled = false;
    }
    return;
  }
  if (form.id === "modal-form" && dialogHandler) {
    const button = form.querySelector('[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    const previousLabel = button.textContent;
    button.textContent = "กำลังบันทึก…";
    const fingerprint = JSON.stringify([...new FormData(form)]);
    if (form.dataset.payload !== fingerprint) {
      form.dataset.payload = fingerprint;
      form.dataset.key = crypto.randomUUID();
    }
    try {
      $("#form-error").classList.add("hidden");
      const done = await dialogHandler(d, form, form.dataset.key);
      if (done) {
        $("#dialog").close();
        await render();
      }
    } catch (err) {
      if ($("#form-error")) {
        $("#form-error").textContent = err.message;
        $("#form-error").classList.remove("hidden");
        $("#form-error").scrollIntoView({ block: "nearest" });
      }
    } finally {
      button.disabled = false;
      button.textContent = previousLabel;
    }
    return;
  }
  if (form.id === "report-filter") {
    state.from = d.from;
    state.to = d.to;
    state.reference = d.reference;
    state.area = d.area;
    state.filter = d.scope === "all" ? "all-cohorts" : "all";
    await render();
  }
});
document.addEventListener("input", (e) => {
  if (e.target.closest("#activity-filter")) clearActivityPreview();
  if (e.target.id === "search") {
    state.query = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (state.page === "members")
        $("#member-results").innerHTML = memberTable(state.pageData.items);
      if (state.page === "checkin")
        $("#roster-results").innerHTML = rosterTable(state.pageData);
    }, 120);
  }
});
document.addEventListener("change", async (e) => {
  try {
    if (e.target.id === 'public-project' || e.target.id === 'public-cohort') {
      if (e.target.id === 'public-project') {state.publicProject=Number(e.target.value);state.publicCohort=null;}
      else state.publicCohort=e.target.value ? Number(e.target.value) : null;
      await renderPublic();return;
    }
    if (e.target.closest("#activity-filter")) {
      clearActivityPreview();
      updateActivityChoices();
      state.activityFilters = Object.fromEntries(new FormData($("#activity-filter")));
    }
    if (e.target.id === "project-context") {
      state.activityReport = null;
      state.activityFilters.course_id = state.activityFilters.session_id = state.activityFilters.area_id = "";
      state.project = Number(e.target.value);
      state.cohort = null;
      state.session = null;
      state.query = "";
      await loadMeta();
      await render();
    }
    if (e.target.id === "cohort-context") {
      state.activityReport = null;
      state.activityFilters.course_id = state.activityFilters.session_id = "";
      state.cohort = Number(e.target.value);
      state.session = null;
      state.query = "";
      await render();
    }
    if (e.target.id === "session-context") {
      state.session = Number(e.target.value);
      state.query = "";
      await render();
    }
    if (e.target.name === "birth_precision")
      $("#birth-fields").innerHTML = birthFields(e.target.value);
    if (e.target.name === "source")
      $("#manual-fields").classList.toggle(
        "hidden",
        e.target.value !== "manual",
      );
  } catch (err) {
    toast(err.message);
  }
});
document.addEventListener("click", async (e) => {
  if (e.target.closest('.public-shell .nav-item[href]')) $('.shell')?.classList.remove('menu-open');
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  try {
    if (b.dataset.action === 'public-dashboard') {await renderPublic();return;}
    if (b.dataset.action === 'staff-portal') {
      if (window.ONG_CONFIG?.mode==='cloud' && !cloudSession) {renderLogin();return;}
      const version=++state.renderVersion;
      try {await loadMeta();if(version!==state.renderVersion)return;state.page='overview';await render();}
      catch(err) {if(version===state.renderVersion)renderLogin(err.code==='UNAUTHENTICATED'?'':err.message);}
      return;
    }
    if (b.dataset.nav) {
      state.page = b.dataset.nav;
      state.query = "";
      state.filter = "all";
      await render();
      return;
    }
    if (b.dataset.filter) {
      state.filter = b.dataset.filter;
      document
        .querySelectorAll("[data-filter]")
        .forEach((x) =>
          x.classList.toggle("active", x.dataset.filter === state.filter),
        );
      $("#roster-results").innerHTML = rosterTable(state.pageData);
      return;
    }
    if (b.dataset.healthMember) {
      state.healthMember = Number(b.dataset.healthMember);
      await render();
      return;
    }
    const action = b.dataset.action,
      id = Number(b.dataset.id);
    if (action === "close-dialog") {
      $("#dialog").close();
      return;
    }
    if (action === "menu") {
      $(".shell").classList.toggle("menu-open");
      return;
    }
    if (action === "logout") {
      await api("/auth/logout", { method: "POST", body: {} });
      csrf = "";
      state.meta = null;
      state.project = state.cohort = state.session = null;
      await renderPublic();
      return;
    }
    if (action === "refresh") {
      await loadMeta();
      await render();
      return;
    }
    if (action?.startsWith("go-")) {
      state.page =
        { settings: "settings", courses: "courses", checkin: "checkin" }[
          action.slice(3)
        ] || "overview";
      if (id) state.session = id;
      state.query = "";
      await render();
      return;
    }
    if (action === "add-member") addMember();
    if (action === "member-detail") await memberDetail(id);
    if (action === "edit-member") editMember();
    if (action === "enroll-existing") await enrollExisting();
    if (action === "change-enrollment") changeEnrollment(id);
    if (action === "member-health") {
      $("#dialog").close();
      state.healthMember = id;
      state.page = "health";
      await render();
    }
    if (action === "check-member") checkMember(id);
    if (action === "correct-attendance") correction(id);
    if (action === "close-session") closeSession();
    if (action === "open-session") {
      showDialog(
        "เปิดเช็กชื่อ",
        `<div class="notice blue">${esc(state.pageData.course.title)} · ${fmtDate(state.pageData.session.scheduled_start)}</div>`,
        async (d, f, key) => {
          await api(`/sessions/${state.session}/open`, {
            method: "POST",
            body: { version: state.pageData.session.version },
            key,
          });
          toast("เปิดเช็กชื่อแล้ว");
          return true;
        },
        "ยืนยันเปิดเช็กชื่อ",
      );
    }
    if (action === "reopen-session")
      reasonDialog(
        "เปิดครั้งเรียนที่ปิดแล้ว",
        "ตรวจประวัติและรายชื่ออีกครั้งก่อนแก้ข้อมูล",
        (reason, key) =>
          api(`/sessions/${state.session}/reopen`, {
            method: "POST",
            body: { version: state.pageData.session.version, reason },
            key,
          }),
      );
    if (action === "add-course") addCourse();
    if (action === "edit-course") addCourse(state.detailCourse);
    if (action === "course-detail") await courseDetail(id);
    if (action === "add-session") sessionForm();
    if (action === "edit-session")
      sessionForm(state.pageData.sessions.find((s) => s.id === id));
    if (action === "cancel-session") {
      const s = state.pageData.sessions.find((s) => s.id === id);
      reasonDialog(
        "ยกเลิกครั้งจัดเรียน",
        "เก็บประวัติเดิมไว้ และไม่นับครั้งนี้ในรายงานการเข้าร่วม",
        (reason, key) =>
          api(`/sessions/${id}/cancel`, {
            method: "POST",
            body: { reason, version: s.version },
            key,
          }),
      );
    }
    if (action === "add-subactivity")
      showDialog(
        "เพิ่มกิจกรรมย่อย",
        field("title", "ชื่อกิจกรรม", "", "text", "required") +
          textarea("description", "รายละเอียด") +
          field("lead_name", "ผู้รับผิดชอบ"),
        async (d, f, key) => {
          await api(`/sessions/${id}/subactivities`, {
            method: "POST",
            body: d,
            key,
          });
          toast("เพิ่มกิจกรรมย่อยแล้ว");
          return true;
        },
      );
    if (action === "add-expense") await expenseForm(false);
    if (action === "allocate") await expenseForm(true);
    if (action === "post-expense" || action === "void-expense") {
      const x = state.pageData.expenses.find((x) => x.id === id),
        verb = action === "post-expense" ? "post" : "void";
      reasonDialog(
        verb === "post" ? "ยืนยันค่าใช้จ่าย" : "ยกเลิกค่าใช้จ่าย",
        `${x.description} · ${baht(x.amount_satang)} บาท`,
        (reason, key) =>
          api(`/expenses/${id}/${verb}`, {
            method: "POST",
            body: { version: x.version, reason },
            key,
          }),
      );
    }
    if (action === "add-health") addHealth();
    if (action === "consent") consentDialog();
    if (action === "withdraw-consent")
      reasonDialog(
        "ถอนความยินยอม",
        "ระงับการใช้ข้อมูลในฐานนี้ และสร้างคำขอให้ผู้รับผิดชอบทบทวน ไม่ลบประวัติอัตโนมัติ",
        (reason, key) =>
          api(`/consents/${id}/withdraw`, {
            method: "POST",
            body: { reason },
            key,
          }),
      );
    if (action === "health-history")
      showDialog(
        "ประวัติข้อมูลสุขภาพทุกครั้ง",
        `<div class="health-private">${state.pageData.health.items.map((h) => `<section class="below"><h3>${fmtDate(h.recorded_on)}</h3>${h.restricted ? '<div class="notice amber">ระงับการใช้ข้อมูลตามฐานการเก็บ</div>' : `<p class="small muted">${sources[h.source_type]} · ข้อมูลที่ได้รับแจ้ง</p>${h.topics.map((t) => `<div class="topic-row"><div>${healthNames[t.topic]}<p>${esc(t.detail || "")}</p></div><span class="pill">${healthStates[t.response_state]}</span></div>`).join("")}`}</section>`).join("")}</div>`,
      );
    if (action === "health-export")
      reasonDialog(
        "ส่งออกข้อมูลสุขภาพเฉพาะบุคคล",
        "ไฟล์มีข้อมูลจำกัดสิทธิ์ กรุณาจัดเก็บตามนโยบายที่อนุมัติ",
        async (reason, key) => {
          const data = await api(
            `/members/${state.healthMember}/health-export`,
            { method: "POST", body: { reason }, key },
          );
          await download(
            new Response(JSON.stringify(data, null, 2), {
              headers: { "Content-Type": "application/json" },
            }),
            "health-record.json",
          );
        },
      );
    if (action === "activity-documents") { state.page = "activity-documents"; await render(); }
    if (action === "print") window.print();
    if (action === "export") {
      const res = await api("/exports", {
        method: "POST",
        body: { filters: state.pageData.filters },
        raw: true,
      });
      await download(res, "attendance.csv");
      toast("ส่งออกตามตัวกรองแล้ว");
    }
    if (action === "add-project") addProject(false);
    if (action === "edit-project") addProject(true);
    if (action === "add-area")
      showDialog(
        "เพิ่มพื้นที่",
        field("name", "ชื่อตำบล", "", "text", "required") +
          field("district", "อำเภอ") +
          field("province", "จังหวัด"),
        async (d, f, key) => {
          await api("/areas", { method: "POST", body: d, key });
          await loadMeta();
          toast("เพิ่มพื้นที่แล้ว");
          return true;
        },
      );
    if (action === "add-cohort") addCohort();
    if (action === "add-policy") addPolicy();
    if (action === "add-user") addUser();
    if (action === "disable-user")
      reasonDialog(
        "ระงับบัญชีเจ้าหน้าที่",
        "จะยกเลิกเซสชันของบัญชีนี้ทันที",
        (reason, key) =>
          api(`/users/${id}/disable`, {
            method: "POST",
            body: { reason },
            key,
          }),
      );
    if (action === "change-password")
      showDialog(
        "เปลี่ยนรหัสผ่าน",
        field(
          "current_password",
          "รหัสผ่านเดิม",
          "",
          "password",
          'required autocomplete="current-password"',
        ) +
          field(
            "new_password",
            "รหัสผ่านใหม่ (อย่างน้อย 12 ตัวอักษร)",
            "",
            "password",
            'required minlength="12" autocomplete="new-password"',
          ),
        async (d, f, key) => {
          await api("/auth/password", { method: "POST", body: d, key });
          $("#dialog").close();
          state.meta = null;
          csrf = "";
          renderLogin("เปลี่ยนรหัสผ่านแล้ว กรุณาเข้าสู่ระบบด้วยรหัสใหม่");
          return false;
        },
      );
  } catch (err) {
    toast(err.message);
  }
});
await renderPublic();
