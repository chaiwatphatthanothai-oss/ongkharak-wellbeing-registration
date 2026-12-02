import { performance } from "node:perf_hooks";
import { writeFileSync, mkdirSync } from "node:fs";
import { fixture, startOfDay, password } from "./helpers.mjs";
import { insert, now } from "../server/db.mjs";
import { createApp } from "../server/http.mjs";
const f = fixture(),
  samples = { search: [], checkin: [] };
f.run(() => {
  for (let i = 1; i <= 5000; i++) {
    const id = insert(f.db, "members", {
      first_project_id: f.project.id,
      fiscal_year: 2570,
      sequence_no: i,
      member_number: `70-${String(i).padStart(3, "0")}`,
      first_name: `สมาชิกสมมติ ${String(i).padStart(4, "0")}`,
      last_name: "ทดสอบ",
      created_at: now(),
      created_by: f.user.id,
    });
    const e = insert(f.db, "enrollments", {
      member_id: id,
      cohort_id: f.cohort.id,
      enrolled_at: now(),
      effective_from: startOfDay(),
    });
    insert(f.db, "enrollment_history", {
      enrollment_id: e,
      status: "active",
      valid_from: startOfDay(),
      actor_id: f.user.id,
    });
  }
});
const ss = f.open(f.session(f.course()));
for (let i = 0; i < 5; i++)
  f.run(() =>
    f.s.createUser({
      username: `staff${i}`,
      display_name: `เจ้าหน้าที่สมมติ ${i}`,
      password,
      role: "staff",
      assignments: [{ cohort_id: f.cohort.id }],
    }),
  );
const app = createApp(f.db);
await new Promise((r) => app.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${app.address().port}`;
try {
  const clients = await Promise.all(
    Array.from({ length: 5 }, async (_, i) => {
      const res = await fetch(base + "/api/auth/login", {
        method: "POST",
        headers: { Origin: base, "Content-Type": "application/json" },
        body: JSON.stringify({ username: `staff${i}`, password }),
      });
      const csrf = (await res.json()).data.csrf_token;
      return { cookie: res.headers.get("set-cookie").split(";")[0], csrf };
    }),
  );
  await Promise.all(
    clients.map(async (client, index) => {
      for (let i = 0; i < 10; i++) {
        let start = performance.now();
        const result = await fetch(
          base +
            `/api/members?cohort_id=${f.cohort.id}&q=${String(i + 1).padStart(3, "0")}`,
          { headers: { Cookie: client.cookie } },
        );
        if (!result.ok) throw Error("Search failed");
        await result.json();
        samples.search.push(performance.now() - start);
        start = performance.now();
        const attendance = await fetch(
          base + `/api/sessions/${ss.id}/check-ins`,
          {
            method: "POST",
            headers: {
              Cookie: client.cookie,
              Origin: base,
              "Content-Type": "application/json",
              "X-CSRF-Token": client.csrf,
              "Idempotency-Key": crypto.randomUUID(),
            },
            body: JSON.stringify({ enrollment_id: index * 10 + i + 1 }),
          },
        );
        if (!attendance.ok) throw Error(await attendance.text());
        await attendance.json();
        samples.checkin.push(performance.now() - start);
      }
    }),
  );
  const summary = {
    members: 5000,
    concurrent_staff: 5,
    requests_per_action: 50,
    node: process.version,
    date: new Date().toISOString(),
    environment: "local SQLite WAL, same-host HTTP, synthetic fixtures",
    metrics: Object.fromEntries(
      Object.entries(samples).map(([key, values]) => {
        values.sort((a, b) => a - b);
        return [
          key,
          {
            p50_ms: Math.round(values[24]),
            p95_ms: Math.round(values[47]),
            max_ms: Math.round(values.at(-1)),
          },
        ];
      }),
    ),
  };
  mkdirSync("test-results", { recursive: true });
  writeFileSync(
    "test-results/performance.json",
    JSON.stringify(summary, null, 2),
  );
  console.log(JSON.stringify(summary, null, 2));
  if (Object.values(summary.metrics).some((x) => x.p95_ms > 2000))
    process.exitCode = 1;
} finally {
  await new Promise((r) => app.close(r));
  f.close();
}
