import { openDatabase, insert, now } from "../server/db.mjs";
import { hashPassword } from "../server/security.mjs";
import { backup, DatabaseSync } from "node:sqlite";
import { mkdirSync, chmodSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
const [command, output] = process.argv.slice(2),
  path = process.env.DATABASE_PATH || "./data/app.sqlite";
if (command === "init") {
  const db = openDatabase(path);
  if (db.prepare("SELECT 1 FROM users").get())
    throw new Error("มีบัญชีแล้ว ใช้หน้าจอผู้ดูแลเพื่อเพิ่มบัญชี");
  const username = process.env.ADMIN_USERNAME,
    password = process.env.ADMIN_PASSWORD;
  if (!username || !password || password.length < 12)
    throw new Error(
      "กำหนด ADMIN_USERNAME และ ADMIN_PASSWORD ความยาวอย่างน้อย 12 ตัวอักษร",
    );
  insert(db, "users", {
    username,
    display_name: process.env.ADMIN_NAME || "ผู้ดูแลระบบ",
    password_hash: hashPassword(password),
    role: "admin",
    permissions: '["report.export"]',
    created_at: now(),
  });
  db.close();
  console.log(
    "ตั้งฐานข้อมูลและผู้ดูแลแล้ว ไม่มีข้อมูลสาธิต ไม่มีสิทธิ์สุขภาพโดยปริยาย",
  );
} else if (command === "backup") {
  const target =
    output ||
    `backups/backup-${new Date().toISOString().replaceAll(":", "-")}.sqlite`;
  if (existsSync(target)) throw new Error("ไฟล์ปลายทางมีอยู่แล้ว");
  mkdirSync(dirname(resolve(target)), { recursive: true, mode: 0o700 });
  const db = openDatabase(path);
  await backup(db, target);
  chmodSync(target, 0o600);
  db.close();
  console.log(
    `สำรองแล้ว: ${resolve(target)} — เก็บ HEALTH_KEY แยกในที่ปลอดภัยด้วย`,
  );
} else if (command === "verify-backup") {
  if (!output || !existsSync(output)) throw new Error("ระบุไฟล์ backup");
  const db = new DatabaseSync(output, { readOnly: true });
  console.log(db.prepare("PRAGMA integrity_check").get());
  console.log(
    "Foreign key issues:",
    db.prepare("PRAGMA foreign_key_check").all().length,
  );
  db.close();
} else
  console.log(
    "node scripts/manage.mjs init | backup [path] | verify-backup <path>",
  );
