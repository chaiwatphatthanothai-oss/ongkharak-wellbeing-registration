# สถาปัตยกรรมและ API ฉบับ pilot

## การตัดสินใจ

เริ่มจาก repository ว่าง มี Node.js 24.22.3 ใช้งานได้ จึงใช้ Node HTTP, SQLite ผ่าน `node:sqlite`, cryptography ผ่าน `node:crypto` และ JavaScript/CSS ในเบราว์เซอร์ โดยไม่มี dependency ภายนอกใน runtime การจัดรูปแบบใช้ Prettier ชั่วคราว ส่วน Playwright ใช้เฉพาะทดสอบ

SQLite เหมาะกับ pilot บนเครื่องเดียว ข้อมูล 5,000 คนและเจ้าหน้าที่ไม่มาก ใช้ WAL, foreign keys, busy timeout และ `BEGIN IMMEDIATE` ครอบคำขอเขียน การขยายหลายโหนดควรเปลี่ยนเป็น PostgreSQL และย้ายกลไก transaction/locking ก่อน

เอกสารทางการที่ตรวจประกอบ: [Node SQLite](https://nodejs.org/docs/latest-v24.x/api/sqlite.html), [Node crypto](https://nodejs.org/docs/latest-v24.x/api/crypto.html) โค้ดทดสอบกับ runtime ที่ติดตั้งจริง ไม่อ้างว่าทดสอบกับ Node เวอร์ชันอื่นแล้ว

## โครงไฟล์

| ไฟล์                    | หน้าที่                                                                         |
| ----------------------- | ------------------------------------------------------------------------------- |
| `server/index.mjs`      | configuration, HTTP server, shutdown                                            |
| `server/http.mjs`       | authentication, cookies, CSRF/origin, throttling, idempotency, static allowlist |
| `server/service.mjs`    | authorization ตาม scope, business rules, API routing, reports                   |
| `server/db.mjs`         | migrations, transactions, database helpers, audit                               |
| `server/security.mjs`   | password hashing, tokens, AES-GCM                                               |
| `server/validation.mjs` | validation และข้อผิดพลาดภาษาไทย                                                 |
| `migrations/`           | schema รุ่น 1 และประวัติแก้ไขรุ่น 2                                             |
| `public/`               | Thai UI, CSS responsive, โลโก้ต้นฉบับ                                           |
| `scripts/`              | init, demo seed, backup verification                                            |
| `tests/`                | business/HTTP/concurrency, browser E2E และ performance                          |

## ขอบเขตและบัญชี

`admin` ดูแลทุกโครงการและบัญชี, `manager` ทำงานในโครงการ/รุ่นที่มอบหมาย, `staff` ทำทะเบียนและเช็กชื่อใน scope ที่มอบหมาย ทุกบทบาทต้องมี `health.read`, `health.write`, `health.export` แยกต่างหาก ผู้จัดการไม่รับสิทธิ์สุขภาพอัตโนมัติ `report.export`, `attendance.correct`, `course.write` เป็นสิทธิ์เพิ่มเติม

บัญชี `admin` ตั้งต้นมีเพียง `report.export` ส่วน demo admin ได้รับ `health.read/write` อย่างชัดเจนเฉพาะฐานสาธิต การค้นสมาชิกนอก scope ไม่แสดงข้อมูล ทะเบียน/roster ไม่ join ตารางสุขภาพ

Session token สุ่ม 256 บิต จัดเก็บเพียง hash ในฐาน ข้อมูลผู้ใช้และสิทธิ์อ่านจากฐานทุกคำขอ Cookie HttpOnly/SameSite=Strict อายุ 8 ชั่วโมง และ Secure ใน production คำขอเขียนต้องมี origin ที่ตรงและ CSRF token ใช้ CSP ปิด inline script, remote resources และการฝัง frame

## กติกาฐานข้อมูล

- ตัวนับตามปี พ.ศ. เต็ม สมาชิกมี unique `(fiscal_year,sequence_no)` และ `member_number` ออกเลขใน transaction เดียวกับการสมัครรุ่น เลขเกิน 999 ขยายความกว้างได้ เลขข้ามศตวรรษชนต้องหยุด
- สมาชิก/การสมัคร/วิชา/ครั้งเรียน/การเข้าเรียนเป็นคนละ entity เลขสมาชิกแก้ไม่ได้ด้วย trigger
- unique `(member_id,cohort_id)` และ `(enrollment_id,session_id)` รองรับคำขอซ้ำ เงื่อนไข cross-cohort บังคับด้วย trigger และ service
- `event_at` เป็นเวลาจริงหรือ null, `recorded_at` เป็นเวลาฝั่ง server และไม่ถูกเปลี่ยนตอนแก้ไข มี revisions และ audit
- ใช้สถานะที่มีผล ณ `scheduled_start` ของครั้งเรียน การสมัครวันนี้หลังเวลาเริ่มไม่ทำให้เกิดสิทธิ์ย้อนหลังอัตโนมัติ หากจำเป็นให้เจ้าหน้าที่กำหนดวันมีผลอย่างชัดเจนผ่านการสมัครและเหตุผล
- ปิดครั้งเรียนสร้าง snapshot ผู้มีสิทธิ์ ไม่เปลี่ยนคนยังไม่บันทึกเป็นขาดโดยอัตโนมัติ ปฏิเสธการแก้ช่วงสมัครที่กระทบครั้งที่ปิดแล้วจนเปิดตรวจสอบใหม่
- เงินเป็น integer สตางค์ ยอดจริง sum เฉพาะ posted ที่ระดับ expense เพียงครั้งเดียว การจัดสรรรวมตัด scope subactivity ออก
- สุขภาพเข้ารหัสด้วยกุญแจแยกจากฐาน ทุก snapshot เป็นข้อมูลใหม่ AAD ผูกกับ member id และมี trigger ห้าม update snapshots
- อ่านสุขภาพตรวจ permission, member scope, policy validity และ consent ปัจจุบัน Audit ไม่บันทึกค่าโรค/ยา แต่บันทึก resource id/ผู้กระทำ/เวลา
- Audit และ entity revisions เป็น append-only ในระดับแอป/trigger ผู้ดูแลฐานที่มีอำนาจ OS ยังแก้ฐานได้ จึงต้องใช้มาตรการควบคุมระบบภายนอกด้วย

## สัญญา API ที่ส่งมอบ

ทุกเส้นทางมี prefix `/api` ผลสำเร็จ JSON เป็น `{ "data": ... }` ข้อผิดพลาดเป็น `{ "error": { "code", "message", "details" } }` คำขอเขียนเป็น JSON พร้อม `X-CSRF-Token`, `Idempotency-Key` และ same-origin cookie (ยกเว้น login)

| กลุ่ม           | เส้นทางหลัก                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| บัญชี           | `POST /auth/login`, `/auth/logout`, `/auth/password`; `GET /me`; `GET/POST /users`; `POST /users/:id/disable`       |
| โครงสร้าง       | `GET/POST /projects`, `PATCH /projects/:id`; `GET/POST /areas`, `GET/POST /cohorts`                                 |
| สมาชิก          | `GET/POST /members`, `POST /members/duplicate-check`, `GET/PATCH /members/:id`                                      |
| การสมัคร        | `POST /cohorts/:id/enrollments`, `PATCH /enrollments/:id`                                                           |
| รายวิชา         | `GET/POST /cohorts/:id/courses`, `PATCH /courses/:id`                                                               |
| ตารางเรียน      | `GET /sessions?cohort_id=`, `POST /courses/:id/sessions`, `PATCH /sessions/:id`                                     |
| เช็กชื่อ        | `GET /sessions/:id/roster`, `POST /sessions/:id/check-ins`, `PATCH /attendance/:id`                                 |
| สถานะครั้งเรียน | `POST /sessions/:id/open`, `/close`, `/reopen`, `/cancel`                                                           |
| กิจกรรมย่อย     | `GET/POST /sessions/:id/subactivities`                                                                              |
| สุขภาพ          | `GET/POST /members/:id/health-snapshots`, `POST /members/:id/health-export`                                         |
| นโยบาย          | `GET/POST /privacy-policies`, `GET/POST /members/:id/consents`, `POST /consents/:id/withdraw`                       |
| แบบประเมิน      | `GET /assessment-definitions` คืนสถานะ not_configured                                                               |
| งบ              | `GET /budget?project_id=`, `POST /budget-allocations`, `POST /expenses`, `/expenses/:id/post`, `/expenses/:id/void` |
| รายงาน          | `GET /reports/summary`, `/reports/attendance-matrix`, `POST /exports` คืน CSV                                       |
| ตรวจสอบ         | `GET /audit-events`, `GET /data-requests` สำหรับ admin                                                              |

ชื่อบาง field ย่อจาก API ร่าง เช่น `project_id` แทน `project_year_id`, `course_id` แทน `cohort_course_id`, ใช้ numeric IDs ภายใน ขอบเขตธุรกิจยังแยกกันครบ ไม่ได้อ้างว่า wire format ตรงเอกสารร่างทุกจุด

การส่งซ้ำต้องใช้ key เดิมและ payload เดิม คีย์เดิมกับข้อมูลต่างกันคืน 409 การเช็กชื่อยังมี unique pair แม้เปลี่ยน key Client เก็บ key เฉพาะฟอร์มระหว่าง retry ไม่ใช้ localStorage เก็บข้อมูลสุขภาพ

Reports รับ `project_id`, `cohort_id`, `area_id`, `from`, `to`, `reference_date` ใน query ส่วน exports รับชุดเดียวกันใน `body.filters` CSV ใส่ UTF-8 BOM, escape quotes, ป้องกัน formula injection และ prefix เลขสมาชิกด้วย apostrophe เพื่อคงข้อความเมื่อ import ใน spreadsheet

## Migrations

ทำ forward migrations อัตโนมัติตาม `schema_migrations` หลังสำรองก่อนอัปเกรด ไม่ทำ destructive down migration ในฐานข้อมูลบุคคล การ rollback ใช้ restore backup คู่กับ source version เดิมในเครื่องทดสอบก่อนนำกลับ ให้ดูคู่มือ backup/restore


## โหมดฟรีบน Google

Frontend เดิมเผยแพร่บน GitHub Pages และส่ง JSON ผ่าน POST text/plain ไป Apps Script /exec โดยใช้ session token แทน cookie ข้ามไซต์ Apps Script เรียก Service เดียวกันด้วย sql.js asm.js และ crypto implementation ที่เข้ากันกับ Node ใช้ ScriptLock, SQLite transactions, snapshot checksum และ atomic Sheets batchUpdate เก็บสถานะและตารางอ่านได้ในชีตส่วนตัว รหัสผ่านยังอยู่ฝั่งเซิร์ฟเวอร์ แยกการอัปเดต frontend ผ่าน GitHub Actions จาก backend ผ่าน clasp ดู cloud/ และ FREE_HOSTING.md
