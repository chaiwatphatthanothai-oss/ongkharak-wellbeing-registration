import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { openDatabase } from "../server/db.mjs";
import { createApp } from "../server/http.mjs";
import { seedDemo } from "./seed.mjs";
if (process.env.NODE_ENV === "production")
  throw new Error("Demo cannot run in production");
mkdirSync("data", { recursive: true, mode: 0o700 });
const credentialsPath = "data/demo-credentials.json";
if (!existsSync(credentialsPath))
  writeFileSync(
    credentialsPath,
    JSON.stringify(
      {
        username: "demo",
        password: randomBytes(12).toString("base64url"),
        healthKey: randomBytes(32).toString("hex"),
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );
const credentials = JSON.parse(readFileSync(credentialsPath, "utf8")),
  db = openDatabase("data/demo.sqlite");
if (!db.prepare("SELECT 1 FROM users").get())
  seedDemo(db, credentials.password, credentials.healthKey);
if (
  !db.prepare("SELECT 1 FROM settings WHERE key='demo' AND value='true'").get()
)
  throw new Error("Not a demo database");
const port = Number(process.env.PORT || 3000),
  origin = `http://127.0.0.1:${port}`;
writeFileSync(
  "data/DEMO_LOGIN.txt",
  `ระบบสาธิตองครักษ์โมเดล (ข้อมูลสมมติเท่านั้น)\n${origin}\nบัญชี: demo\nรหัสผ่าน: ${credentials.password}\n\nหากเคยเปลี่ยนรหัสผ่านผ่านหน้าจอ ให้ใช้รหัสผ่านที่เปลี่ยนล่าสุด\n`,
  { mode: 0o600 },
);
const server = createApp(db, { origin, healthKey: credentials.healthKey });
server.listen(port, "127.0.0.1", () =>
  console.log(
    `ระบบสาธิต: ${origin}\nบัญชี: demo\nรหัสผ่านอยู่ในไฟล์ data/DEMO_LOGIN.txt (เฉพาะเครื่องนี้)`,
  ),
);
const stop = () =>
  server.close(() => {
    db.close();
    process.exit(0);
  });
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
