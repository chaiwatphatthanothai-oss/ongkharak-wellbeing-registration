import { openDatabase } from "./db.mjs";
import { createApp } from "./http.mjs";
const production = process.env.NODE_ENV === "production";
const host = process.env.HOST || "127.0.0.1",
  port = Number(process.env.PORT || 3000),
  origin = process.env.APP_ORIGIN || `http://${host}:${port}`;
if (
  production &&
  (!origin.startsWith("https://") || process.env.SECURE_COOKIE !== "true")
)
  throw new Error(
    "Production requires HTTPS APP_ORIGIN and SECURE_COOKIE=true",
  );
const key = process.env.HEALTH_KEY || null;
if (key && !/^[a-f\d]{64}$/i.test(key))
  throw new Error("HEALTH_KEY must be 32 bytes encoded as hex");
const db = openDatabase(process.env.DATABASE_PATH || "./data/app.sqlite");
const server = createApp(db, {
  origin,
  secureCookie: process.env.SECURE_COOKIE === "true",
  healthKey: key,
});
server.listen(port, host, () => console.log(`ระบบองครักษ์โมเดล: ${origin}`));
const stop = () =>
  server.close(() => {
    db.close();
    process.exit(0);
  });
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
