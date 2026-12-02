# ระบบออนไลน์แบบไม่มีค่าโฮสต์

หน้าเว็บอยู่บน GitHub Pages (repository สาธารณะ) และเรียก Google Apps Script ที่ทำงานในบัญชีเจ้าของ ระบบเก็บข้อมูลใน Google Sheets แบบส่วนตัว ห้ามแชร์ชีตเป็น Anyone with the link

## การทำงานของข้อมูล

- ลงทะเบียน เช็กชื่อ งบประมาณ และจัดการบัญชีผ่านเว็บไซต์เท่านั้น
- ตาราง projects, areas, cohorts, members, enrollments, courses, sessions, attendance, allocations, expenses เป็นสำเนาอ่านได้ที่อัปเดตทุกครั้งที่บันทึก การแก้เซลล์โดยตรงไม่เปลี่ยนฐานข้อมูล และจะถูกแทนที่เมื่อมีการบันทึกครั้งต่อไป
- แท็บซ่อน `_database` คือฐานข้อมูลหลัก SQLite ที่บีบอัด แบ่งเป็นเซลล์ และตรวจ SHA-256 ห้ามแก้ไขหรือลบ
- Apps Script ใช้ ScriptLock ครอบการอ่าน ตรวจสิทธิ์ และเขียนทั้งคำขอ การอัปเดต snapshot และตารางอ่านได้ใช้ Advanced Sheets service (Sheets.Spreadsheets.batchUpdate) แบบ atomic
- รหัสผ่านเก็บเป็น scrypt hash ในฐานข้อมูลส่วนตัว ไม่มีในหน้าเว็บหรือ GitHub ข้อมูลสุขภาพเข้ารหัส AES-GCM ด้วย HEALTH_KEY ใน Script Properties
- การเข้าสู่ระบบเก็บเฉพาะ session token ใน sessionStorage ของแท็บ อายุไม่เกิน 8 ชั่วโมง ออกจากระบบจะเพิกถอน token ฝั่งเซิร์ฟเวอร์
- ผู้ดูแลเริ่มต้นไม่มีสิทธิ์สุขภาพโดยปริยาย ต้องตั้งนโยบายและกำหนดสิทธิ์ก่อนรับข้อมูลสุขภาพ

## ติดตั้งหรืออัปเดต

1. ใช้ Node.js 24 และ `pnpm install --frozen-lockfile`
2. `pnpm run build:cloud` สร้าง build/apps-script (ไม่ส่งขึ้น GitHub)
3. Manifest เปิด Advanced Sheets service และขอเฉพาะสิทธิ์ Google Sheets ใช้ clasp เชื่อมบัญชีเจ้าของและโครงการ Apps Script เปิด Apps Script API ที่ https://script.google.com/home/usersettings ถ้าจำเป็น
4. ตั้ง Script Properties: SPREADSHEET_ID และ HEALTH_KEY (hex 64 ตัว ห้ามเผยแพร่) นำ snapshot ฐานข้อมูลที่มีผู้ดูแลแล้วใส่ชีตตามรูปแบบใน cloud/entry.mjs
5. รันฟังก์ชัน setupProduction ใน editor เพื่อตรวจฐานข้อมูลและสร้างตารางอ่านได้ (ฟังก์ชันนี้อยู่ใน Setup.js เฉพาะ deployment ไม่ใช่ API สาธารณะ)
6. Deploy เป็น Web app, Execute as Me, Who has access Anyone การเปิด API สาธารณะไม่ได้เปิดฐานข้อมูล: ทุกข้อมูลและการเปลี่ยนแปลงยังต้องตรวจบัญชีและสิทธิ์ในระบบ
7. ตั้ง public/config.js เป็น `{mode:'cloud',apiUrl:'https://script.google.com/macros/s/DEPLOYMENT_ID/exec'}` ใช้ /exec ของ versioned deployment เท่านั้น
8. GitHub Settings → Pages → Source: GitHub Actions แล้ว push main เพื่อเผยแพร่เฉพาะ public/
9. เมื่อเปลี่ยน backend ต้อง push Apps Script และอัปเดต deployment เป็นเวอร์ชันใหม่ด้วย การ push GitHub อัปเดตเฉพาะหน้าเว็บ

## สำรองและกู้คืน

ทำสำเนา Google Sheet ทั้งไฟล์ รวมแท็บซ่อน `_database` และเก็บ HEALTH_KEY แยกอย่างปลอดภัย สำรองก่อนปรับโครงสร้างหรือรีเซ็ต หยุดใช้งานระหว่างกู้คืน และเปลี่ยน SPREADSHEET_ID ไปยังสำเนาที่ตรวจสอบแล้วผ่าน Script Properties หลังการกู้คืนควรเพิกถอน session เดิม

## ข้อจำกัดของบริการฟรี

Google Apps Script และ Sheets มีโควตาต่อวันและจำกัดเวลารัน ไม่มี SLA สำหรับระบบนี้ ถ้าเกินโควตาจะบันทึกไม่ได้และต้องรอ ไม่เปิดบริการเสียเงินอัตโนมัติ ระบบปฏิเสธการเขียนที่ payload ใหญ่กว่า 8 MiB โดยเก็บข้อมูลเดิมไว้ แบบนี้เหมาะกับทีมขนาดเล็กและต้องวัดความเร็วบนบริการจริงก่อนเพิ่มผู้ใช้งานจำนวนมาก ผลทดสอบประสิทธิภาพ Node/SQLite ในเครื่องไม่ใช่ผลทดสอบ Apps Script

เอกสารอ้างอิง: https://developers.google.com/apps-script/guides/services/quotas และ https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
