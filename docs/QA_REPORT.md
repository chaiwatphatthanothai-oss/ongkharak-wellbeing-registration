# ผลตรวจรับฉบับ pilot — 2 ธันวาคม 2569

สภาพแวดล้อม: macOS, Node.js v24.22.3, SQLite 3.54.1, Chrome headless ผ่าน Playwright, Asia/Bangkok ใช้ข้อมูลสมมติในฐานแยกจากสาธิต/ฐานจริง

## ผลที่รันจริง

| ชุดทดสอบ                                      | ผล                                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------------------- |
| Business rules (`tests/business.test.mjs`)    | 23 ผ่าน                                                                            |
| HTTP/security (`tests/http.test.mjs`)         | 7 ผ่าน รวม parent test                                                             |
| Google Sheets runtime (`tests/cloud.test.mjs`) | 5 ผ่าน: authentication, snapshot, retries, registration, atomic failure/checksum/lock |
| Browser E2E                                   | 11 ขั้นตอนผ่าน รวมยกเลิกฟอร์มและคำตอบเครือข่ายสูญหายแล้วส่งซ้ำ; ไม่มี script error |
| ข้อมูล 5,000 คน / เจ้าหน้าที่พร้อมกัน 5 บัญชี | 50 searches + 50 check-ins สำเร็จ                                                  |
| Backup/restore                                | integrity และ FK ผ่าน ตรวจสมาชิกและถอดรหัสสุขภาพด้วยกุญแจเดิมจากฐานที่กู้คืนผ่าน   |

ผลเชิงตัวเลขจากการวัดครั้งล่าสุด: search p50 **482 ms**, p95 **906 ms**, max **932 ms**; check-in p50 **683 ms**, p95 **1,114 ms**, max **1,163 ms** เป็น HTTP จากเครื่องเดียวกันและฐาน WAL ในเครื่องนี้ ไม่ใช่ SLA บนโฮสต์จริง

## ขอบเขตหลักที่ตรวจ

- เลขสมาชิกตามปีโครงการที่เลือก, ข้ามปี, shared counter ข้ามตำบล, สมาชิกเดิมเลขเดิม, ลำดับเกิน 999, ไม่ reuse เลขที่ยุติ, century collision rollback
- 20 SQLite writers พร้อมกันใช้ connection แยกใน worker threads ได้เลขไม่ซ้ำ; HTTP retries สร้างสมาชิกครั้งเดียวและ payload เปลี่ยนคืน conflict
- ตรวจชื่ออาจซ้ำพร้อมเหตุผล ไม่ merge, เบอร์ญาติร่วมกัน, วันเกิดบางส่วน, no surname, invalid date และ rollback การสร้าง/สมัครทั้งชุด
- จำกัด scope สมาชิก/รุ่น/โครงการ และไม่ให้ manager มี health permission โดยอัตโนมัติ
- เช็กชื่อซ้ำ 20 HTTP requests ได้ attendance/time เดิม ไม่ข้ามรุ่นหรือผู้ไม่มีสิทธิ์ ณ วันจัด
- unrecorded ไม่เท่ากับ absent, ช่วงถอนตัว/สมัครช้า, ปิดครั้งพร้อม check-in ไม่ทับ present, transaction ปิด rollback เมื่อ conflict
- manual event time null, correction revision, optimistic version, ปฏิเสธเช็กชื่อครั้งปิด/ยกเลิก, เลื่อนกำหนดเก็บข้อมูลเดิม
- ชดเชยหลายครั้งไม่เพิ่มเครดิตวิชาเกินหนึ่ง, คนเดียวหลายรุ่นนับ distinct หนึ่ง, ไม่สร้างผลจบ
- health encrypted snapshot แยกจาก roster, unknown/not_asked ไม่กลายเป็นไม่มีโรค, ไม่ใส่สุขภาพใน audit, authority ผู้แทน, consent withdrawal, health.export แยกสิทธิ์
- งบย่อยไม่บวกรวมแม่, expense posted หนึ่งรายการนับครั้งเดียว, 0.10 + 0.20 บาท = 0.30, draft/void ไม่นับ, null/0 แยก, policy เกินงบ, cross-project scope rejection
- รายงานตัด planned/อนาคต/ยกเลิก, ตัวหาร, CSV filters, BOM, formula injection และเลขสมาชิกเป็นข้อความ
- HTTP anonymous rejection, origin/CSRF, HttpOnly cookies, rate limit, logout และ static file allowlist
- UI login, สร้างทะเบียนแล้ว reload, duplicate review, ยืนยันบุคคลก่อนเช็กชื่อ, เพิ่มวิชา/ตาราง/กิจกรรม, draft-post-void, ประวัติสุขภาพ, CSV, settings และทุกเมนูบน 360/390px

## จุดที่แก้จากผลทดสอบ

- วันสมัครที่มีผลเที่ยงคืนเวลาไทยถูกตีความย้อนหลังเพราะเทียบวัน UTC: เปลี่ยนเป็นวัน Asia/Bangkok
- ตัวเลขงบประมาณบนมือถือทำให้การ์ดดันหน้าเกินจอ: ใช้ grid minmax(0,1fr) และปรับตัวเลข/หน่วยให้จัดบรรทัดได้
- ปุ่มยกเลิกภายในฟอร์มต้องระบุ `type=button` อย่างชัดเจน ป้องกัน native submit โดยไม่ตั้งใจ
- เก็บ revision ของข้อมูลก่อนเลื่อนกำหนดและแก้ทะเบียน/วิชา/โครงการ แยกจาก audit ทั่วไป

## ยังไม่อ้างว่าผ่าน

เกณฑ์เกี่ยวกับเครื่องมือประเมิน/ก่อน–หลัง (H10) อยู่ใน disabled state ไม่มีเครื่องมืออนุมัติ; แม่แบบกลาง (A14) ยังไม่ใช่ workflow ที่พัฒนา; attachments, full retention/privacy request lifecycle, SSO/MFA ยังไม่ทดสอบ/ส่งมอบ ให้ดู KNOWN_LIMITATIONS.md

ไม่ได้ทดสอบทุก acceptance ID แยกแบบหนึ่งต่อหนึ่ง และไม่ใช้ผล mockup เดิมเป็นหลักฐานของระบบนี้ เก็บผล machine-readable และภาพหน้าจอที่รันล่าสุดใน `test-results/`


## ระบบออนไลน์ฟรี — ผลทดสอบ 2 ธันวาคม 2569

- เว็บไซต์ GitHub Pages เผยแพร่สำเร็จ และ CI ของรุ่น backend ล่าสุดผ่าน 35 tests รวม parent test
- ทดสอบ Apps Script web app version 4 จริง 14 คำขอ: login, metadata, โครงการ, พื้นที่, รุ่น, สมาชิก, รายวิชา, ครั้งเรียน, เปิดเช็กชื่อ, อ่านทะเบียน, เช็กชื่อ, ส่งซ้ำด้วย idempotency key เดิม, รายงาน และ logout — ผ่านทั้งหมด
- ตรวจใน Google Sheets พบสมาชิกทดสอบหนึ่งคนและ attendance หนึ่งรายการจริง การส่งเช็กชื่อซ้ำไม่เพิ่มแถว
- คำขอจริงใช้ประมาณ 4–9 วินาทีในรอบนี้ (รวม 90.7 วินาทีสำหรับ 14 คำขอ) เป็นการวัดกลุ่มเล็ก ไม่ใช่ SLA หรือผลทดสอบ 5,000 คนบน Google
- ทดสอบเว็บ GitHub Pages ผ่านเบราว์เซอร์: เข้าบัญชี Umaporn ได้, อ่านข้อมูลที่บันทึกจากอีก session ได้, logout ได้ และเข้าระบบหลังล้างข้อมูลเห็นหน้าเริ่มต้น/ตั้งค่าโครงการ
- สำรองและตรวจว่ามีเฉพาะข้อมูลทดสอบก่อนล้าง จากนั้นล้างข้อมูลสมมติทั้ง snapshot และตารางอ่านได้ใน batch เดียว ตรวจฐานเริ่มต้นไม่มีโครงการ พื้นที่ รุ่น สมาชิก รายวิชา ตารางเรียน เช็กชื่อ หรือรายจ่าย เหลือผู้ดูแล Umaporn และประวัติเข้าระบบตรวจรับเท่านั้น
- แก้ปัญหาที่พบจริง: ไวยากรณ์ไลบรารีเป็น ES2019, ระบุ MIME ของ gzip สำหรับ Utilities.ungzip และใช้ Advanced Sheets service เพื่อตั้ง API ในโครงการ Google ที่จัดการให้อัตโนมัติ
