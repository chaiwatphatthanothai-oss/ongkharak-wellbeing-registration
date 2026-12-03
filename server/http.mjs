import { publicDashboard } from './public-dashboard.mjs';
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve, extname } from "node:path";
import { transaction, insert, now, root, audit } from "./db.mjs";
import { token, digest, verifyPassword, hashPassword } from "./security.mjs";
import { ApiError, fail, text } from "./validation.mjs";
import { Service, csvReport } from "./service.mjs";

const dummyHash = hashPassword(token());
const publicFiles = new Set([
  "/",
  "/index.html",
  "/app.js",
  "/activity-documents.js",
  "/config.js",
  "/style.css",
  "/assets/logo.png",
  "/assets/fonts/Sarabun-Regular.ttf",
  "/assets/fonts/Sarabun-Bold.ttf",
  "/assets/fonts/Prompt-Regular.ttf",
  "/assets/fonts/Prompt-Bold.ttf",
]);
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".ttf": "font/ttf",
};
const json = (res, status, data) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
};
async function body(req) {
  let size = 0,
    chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 128 * 1024) fail(413, "TOO_LARGE", "ข้อมูลมีขนาดใหญ่เกินไป");
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const b = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!b || typeof b !== "object" || Array.isArray(b)) throw Error();
    return b;
  } catch {
    fail(400, "INVALID_JSON", "รูปแบบข้อมูลไม่ถูกต้อง");
  }
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, canonical(value[k])]),
    );
  return value;
}
export function createApp(db, config = {}) {
  const server = createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );
    if (config.secureCookie)
      res.setHeader("Strict-Transport-Security", "max-age=31536000");
    try {
      const url = new URL(req.url, "http://localhost"),
        path = url.pathname,
        method = req.method;
      if (!path.startsWith("/api/")) {
        if (method !== "GET" || !publicFiles.has(path))
          fail(404, "NOT_FOUND", "ไม่พบหน้าเว็บ");
        if (path === "/config.js") {
          res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
          res.end("window.ONG_CONFIG = {mode:'local',apiUrl:''};");
          return;
        }
        const filename = resolve(
          root,
          "public",
          path === "/" ? "index.html" : path.slice(1),
        );
        const data = readFileSync(filename);
        res.writeHead(200, { "Content-Type": mime[extname(filename)] });
        res.end(data);
        return;
      }
      const route = path.slice(4),
        mutating = !["GET", "HEAD"].includes(method);
      if (mutating) {
        const origin =
          config.origin || `http://127.0.0.1:${server.address().port}`;
        if (req.headers.origin !== origin)
          fail(
            403,
            "ORIGIN_REJECTED",
            "แหล่งคำขอไม่ถูกต้อง โปรดเปิดระบบผ่านที่อยู่ที่กำหนด",
          );
        if (!req.headers["content-type"]?.startsWith("application/json"))
          fail(415, "JSON_REQUIRED", "ต้องส่งข้อมูลแบบ JSON");
      }
      const b = mutating ? await body(req) : {};
      if (route === "/public/dashboard" && method === "GET") {
        json(res,200,{data:publicDashboard(db,Object.fromEntries(url.searchParams))});
        return;
      }
      const sessionCookie = (req.headers.cookie || "")
        .split(";")
        .map((s) => s.trim())
        .find((s) => s.startsWith("ong_session="))
        ?.slice(12);
      const auth = sessionCookie
        ? db
            .prepare(
              "SELECT s.*,u.username,u.display_name,u.role,u.permissions,u.active FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1",
            )
            .get(digest(sessionCookie), now())
        : null;
      if (route === "/auth/login" && method === "POST") {
        const username = text(b.username, "ชื่อบัญชี", {
            required: true,
            max: 100,
          }),
          password = text(b.password, "รหัสผ่าน", { required: true, max: 200 }),
          key = digest(`${req.socket.remoteAddress}:${username.toLowerCase()}`),
          ipKey = digest(`ip:${req.socket.remoteAddress}`),
          time = Date.now();
        for (const [attemptKey, limit] of [
          [key, 10],
          [ipKey, 60],
        ]) {
          const attempt = db
            .prepare("SELECT * FROM login_attempts WHERE key=?")
            .get(attemptKey);
          if (
            attempt &&
            time - attempt.window_start < 15 * 60 * 1000 &&
            attempt.attempts >= limit
          )
            fail(
              429,
              "RATE_LIMITED",
              "ลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอ 15 นาที",
            );
        }
        const u = db
            .prepare("SELECT * FROM users WHERE username=? COLLATE NOCASE")
            .get(username),
          valid = verifyPassword(password, u?.password_hash || dummyHash);
        if (!u || !u.active || !valid) {
          for (const attemptKey of [key, ipKey])
            db.prepare(
              "INSERT INTO login_attempts VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN ?-window_start>900000 THEN 1 ELSE attempts+1 END,window_start=CASE WHEN ?-window_start>900000 THEN ? ELSE window_start END",
            ).run(attemptKey, time, time, time, time);
          audit(db, null, "login_failed", "auth", null);
          fail(
            401,
            "INVALID_CREDENTIALS",
            "ชื่อบัญชีหรือรหัสผ่านไม่ถูกต้อง หรือบัญชีถูกระงับ",
          );
        }
        db.prepare("DELETE FROM login_attempts WHERE key=?").run(key);
        db.prepare("DELETE FROM auth_sessions WHERE expires_at<=?").run(now());
        if (auth)
          db.prepare("DELETE FROM auth_sessions WHERE token_hash=?").run(
            auth.token_hash,
          );
        const raw = token(),
          csrf = token();
        insert(db, "auth_sessions", {
          token_hash: digest(raw),
          user_id: u.id,
          csrf_token: csrf,
          expires_at: new Date(time + 8 * 60 * 60 * 1000).toISOString(),
        });
        audit(db, u, "login", "auth", u.id);
        res.setHeader(
          "Set-Cookie",
          `ong_session=${raw}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${config.secureCookie ? "; Secure" : ""}`,
        );
        json(res, 200, { data: { csrf_token: csrf, metadata: {...new Service(db,u,config).metadata(),csrf_token:csrf} } });
        return;
      }
      if (!auth) fail(401, "UNAUTHENTICATED", "กรุณาเข้าสู่ระบบใหม่");
      const user = {
        id: auth.user_id,
        username: auth.username,
        display_name: auth.display_name,
        role: auth.role,
        permissions: auth.permissions,
      };
      if (mutating && req.headers["x-csrf-token"] !== auth.csrf_token)
        fail(403, "CSRF_REJECTED", "เซสชันไม่ถูกต้อง กรุณาโหลดหน้าใหม่");
      if (route === "/auth/logout" && method === "POST") {
        db.prepare("DELETE FROM auth_sessions WHERE token_hash=?").run(
          auth.token_hash,
        );
        res.setHeader(
          "Set-Cookie",
          "ong_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
        );
        json(res, 200, { data: { signed_out: true } });
        return;
      }
      if (route === "/auth/password" && method === "POST") {
        const current = text(b.current_password, "รหัสผ่านเดิม", {
            required: true,
            max: 200,
          }),
          next = text(b.new_password, "รหัสผ่านใหม่", {
            required: true,
            max: 200,
          });
        if (next.length < 12)
          fail(422, "WEAK_PASSWORD", "รหัสผ่านต้องอย่างน้อย 12 ตัวอักษร");
        const row = db
          .prepare("SELECT password_hash FROM users WHERE id=?")
          .get(user.id);
        if (!verifyPassword(current, row.password_hash))
          fail(403, "INVALID_CREDENTIALS", "รหัสผ่านเดิมไม่ถูกต้อง");
        transaction(db, () => {
          db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(
            hashPassword(next),
            user.id,
          );
          db.prepare("DELETE FROM auth_sessions WHERE user_id=?").run(user.id);
          audit(db, user, "password_change", "user", user.id);
        });
        json(res, 200, { data: { signed_out: true } });
        return;
      }
      const service = new Service(db, user, config),
        query = Object.fromEntries(url.searchParams);
      if (route === '/activity-exports' && method === 'POST') {
        const result = service.exportActivity(b.filters || {}, b.format || 'document');
        res.setHeader('Cache-Control', 'no-store');
        if (result.csv !== undefined) {
          res.writeHead(200, {'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="activity-roster.csv"'});
          res.end(result.csv);
        } else json(res, 200, result);
        return;
      }
      if (route === "/exports" && method === "POST") {
        service.require("report.export");
        const report = service.report(b.filters || {});
        service.log("export", "attendance", null, null, report.filters);
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="attendance.csv"',
        });
        res.end(csvReport(report));
        return;
      }
      let data;
      if (mutating) {
        const key = text(req.headers["idempotency-key"], "รหัสคำขอ", {
            required: true,
            max: 200,
          }),
          requestHash = digest(JSON.stringify(canonical(b))),
          routeScope = `${method}:${route}`;
        data = transaction(db, () => {
          const previous = db
            .prepare(
              "SELECT * FROM idempotency WHERE actor_id=? AND route=? AND key=?",
            )
            .get(user.id, routeScope, key);
          if (previous) {
            if (previous.request_hash !== requestHash)
              fail(
                409,
                "IDEMPOTENCY_CONFLICT",
                "รหัสคำขอนี้ถูกใช้กับข้อมูลอื่นแล้ว",
              );
            // Recheck current permissions before replay; health payloads are never cached here.
            if (
              user.role === "staff" &&
              /^\/(projects|areas|cohorts$|expenses|budget|users|privacy-policies)/.test(
                route,
              )
            )
              service.manager();
            const memberMatch = route.match(/^\/members\/(\d+)/);
            if (memberMatch) service.member(memberMatch[1]);
            if (route.includes("health"))
              service.require(
                route.includes("export") ? "health.export" : "health.write",
              );
            return JSON.parse(previous.response_json);
          }
          const result = service.dispatch(method, route, b, query);
          if (!route.endsWith("health-export"))
            insert(db, "idempotency", {
              actor_id: user.id,
              route: routeScope,
              key,
              request_hash: requestHash,
              response_json: JSON.stringify(result),
              created_at: now(),
            });
          return result;
        });
      } else data = service.dispatch(method, route, b, query);
      if (route === "/me") data.csrf_token = auth.csrf_token;
      json(res, 200, { data });
    } catch (error) {
      if (error instanceof ApiError) {
        json(res, error.status, {
          error: {
            code: error.code,
            message: error.message,
            details: error.details,
          },
        });
      } else if (
        error.code?.startsWith("ERR_SQLITE") &&
        /UNIQUE constraint/.test(error.message)
      ) {
        json(res, 409, {
          error: {
            code: "DUPLICATE_RECORD",
            message: "ข้อมูลนี้มีอยู่แล้ว กรุณาโหลดข้อมูลล่าสุด",
          },
        });
      } else {
        console.error("Request failed:", error.code || error.name);
        json(res, 500, {
          error: {
            code: "INTERNAL_ERROR",
            message: "บันทึกไม่สำเร็จ กรุณาลองใหม่หรือติดต่อผู้ดูแล",
          },
        });
      }
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  return server;
}
