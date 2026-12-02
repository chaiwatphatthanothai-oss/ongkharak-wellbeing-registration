# แหล่งข้อมูลและอัตลักษณ์

- `public/assets/logo.png` คัดลอกจาก `logo ONG-M-2-01.png` ที่ผู้ใช้แนบโดยไม่แก้ภาพ ไม่วาดตราขึ้นใหม่ ใช้ `object-fit: contain` คงสัดส่วน
- ฟอนต์หน้าเว็บ: Prompt สำหรับหัวข้อ เมนู ปุ่ม และตัวเลขสรุป; Sarabun สำหรับเนื้อหา แบบฟอร์ม และตาราง เก็บไฟล์ฟอนต์ไว้ใน `public/assets/fonts/` เพื่อโหลดจากเว็บไซต์เดียวกัน พร้อม `font-display: swap` และใบอนุญาต SIL Open Font License แหล่งต้นฉบับ: https://github.com/google/fonts/tree/main/ofl/prompt และ https://github.com/google/fonts/tree/main/ofl/sarabun
- `reference-specification.html` สำเนา SPECIFICATION_READABLE.html ตามที่ผู้ใช้ให้
- `reference-mockup.html` สำเนาต้นแบบเดิมสำหรับตรวจทิศทาง ไม่ใช่แอปที่ส่งมอบและไม่ใช้เป็น authentication/storage
- `reference-prompt.md` สำเนา CODEX_PROMPT.md เป็นเอกสารประกอบขอบเขต ไม่ได้ให้อำนาจเปิดบริการสาธารณะหรือเชื่อมข้อมูลจริง
- `specification.txt` ข้อความที่แยกจากเอกสารรวมเพื่อค้นและตรวจข้อกำหนด
- ชื่อร่าง 16 วิชาใน `scripts/seed.mjs` มาจาก mockup ที่แนบ ไม่อ้างว่าอนุมัติแล้ว ไม่ seed ลงฐานปกติ
- เอกสารต้นทางแยกชื่อ DATA_MODEL.md / API_CONTRACT.md / ACCEPTANCE_TESTS.md ฯลฯ ไม่ได้แนบมาเป็นไฟล์อิสระ แต่มีเนื้อหาอยู่ใน SPECIFICATION_READABLE.html จึงอ่านจากเอกสารรวมนั้น

วันที่ ตำบล บุคคล วงเงิน และประวัติสุขภาพใน seed เป็นข้อมูลสมมติทั้งหมด ทิศทาง UI ใช้ฟ้าเป็นสีการทำงาน และสีเหลือง/ชมพูเป็นองค์ประกอบจากอัตลักษณ์ ไม่มีรูปบุคคลจริงหรือบริการติดตามภายนอก
