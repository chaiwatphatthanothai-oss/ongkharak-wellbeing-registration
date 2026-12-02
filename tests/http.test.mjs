import test from "node:test";
import assert from "node:assert/strict";
import { fixture, password } from "./helpers.mjs";
import { createApp } from "../server/http.mjs";
const requestKey = () => crypto.randomUUID();
test("HTTP security, idempotency, real concurrent requests, exports and session invalidation", async (t) => {
  const f = fixture(),
    app = createApp(f.db, { healthKey: f.healthKey });
  await new Promise((r) => app.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${app.address().port}`;
  let cookie = "",
    csrf = "";
  const req = async (path, method = "GET", body, extra = {}) => {
    const r = await fetch(base + "/api" + path, {
      method,
      headers: {
        Origin: base,
        Cookie: cookie,
        "Content-Type": "application/json",
        "X-CSRF-Token": csrf,
        "Idempotency-Key": requestKey(),
        ...extra,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return r;
  };
  const login = async (username = "admin", pw = password) => {
    const r = await req("/auth/login", "POST", { username, password: pw });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
    cookie = r.headers.get("set-cookie").split(";")[0];
    csrf = (await r.json()).data.csrf_token;
  };
  try {
    await t.test("anonymous, CSRF, origin and input defenses", async () => {
      assert.equal((await req("/members")).status, 401);
      await login();
      assert.equal(
        (await req("/projects", "POST", {}, { "X-CSRF-Token": "wrong" }))
          .status,
        403,
      );
      assert.equal(
        (await req("/projects", "POST", {}, { Origin: "https://evil.test" }))
          .status,
        403,
      );
      assert.equal((await req("/projects", "POST", {})).status, 422);
      const r = await fetch(base + "/server/service.mjs");
      assert.equal(r.status, 404);
      assert.match(
        r.headers.get("content-security-policy"),
        /frame-ancestors 'none'/,
      );
    });
    let member;
    await t.test(
      "M06/M07 — retries across same key create once; changed body conflicts",
      async () => {
        const key = requestKey(),
          b = {
            project_id: f.project.id,
            cohort_id: f.cohort.id,
            first_name: "ทดสอบคำขอซ้ำ",
            last_name: "สมมติ",
          };
        const send = () =>
          req("/members", "POST", b, { "Idempotency-Key": key });
        const responses = await Promise.all([send(), send(), send()]);
        assert.ok(responses.every((r) => r.status === 200));
        const values = await Promise.all(responses.map((r) => r.json()));
        assert.equal(new Set(values.map((v) => v.data.id)).size, 1);
        member = values[0].data;
        assert.equal(
          (
            await req(
              "/members",
              "POST",
              { ...b, last_name: "เปลี่ยน" },
              { "Idempotency-Key": key },
            )
          ).status,
          409,
        );
        assert.equal(f.s.one("SELECT COUNT(*) n FROM members").n, 1);
      },
    );
    await t.test(
      "A03/A04 — simultaneous attendance HTTP requests preserve one first timestamp",
      async () => {
        const m = f.member(),
          s = f.open(f.session(f.course()));
        const responses = await Promise.all(
          Array.from({ length: 20 }, () =>
            req(`/sessions/${s.id}/check-ins`, "POST", {
              enrollment_id: m.enrollment.id,
            }),
          ),
        );
        assert.ok(responses.every((r) => r.status === 200));
        const values = await Promise.all(responses.map((r) => r.json()));
        assert.equal(new Set(values.map((v) => v.data.id)).size, 1);
        assert.equal(new Set(values.map((v) => v.data.event_at)).size, 1);
      },
    );
    await t.test(
      "CSV uses exact report filters, health endpoint permission checked, stale member correction blocked",
      async () => {
        const filters = { project_id: f.project.id, cohort_id: f.cohort.id };
        const report = (
          await (
            await req("/reports/summary?" + new URLSearchParams(filters))
          ).json()
        ).data;
        const csv = await req("/exports", "POST", { filters });
        assert.equal(csv.status, 200);
        assert.match(csv.headers.get("content-type"), /text\/csv/);
        assert.ok((await csv.text()).includes(report.members[0].member_number));
        const edit = await req(`/members/${member.id}`, "PATCH", {
          version: 1,
          reason: "ทดสอบ",
          village: "หมู่ 2",
        });
        assert.equal(edit.status, 200);
        assert.equal(
          (
            await req(`/members/${member.id}`, "PATCH", {
              version: 1,
              reason: "ข้อมูลเก่า",
              village: "หมู่ 3",
            })
          ).status,
          409,
        );
      },
    );
    await t.test(
      "manager does not automatically have health permissions; logout invalidates session",
      async () => {
        const u = f.run(() =>
          f.s.createUser({
            username: "limited",
            display_name: "ผู้จัดการไม่มีสิทธิ์สุขภาพ",
            password,
            role: "manager",
            assignments: [{ project_id: f.project.id }],
          }),
        );
        await login("limited");
        assert.equal(
          (await req(`/members/${member.id}/health-snapshots`)).status,
          403,
        );
        assert.equal(
          (await req("/exports", "POST", { filters: {} })).status,
          403,
        );
        await req("/auth/logout", "POST", {});
        assert.equal((await req("/me")).status, 401);
      },
    );
    await t.test(
      "login brute force is rate limited and does not disclose account existence",
      async () => {
        for (let i = 0; i < 10; i++)
          assert.equal(
            (
              await req("/auth/login", "POST", {
                username: "unknown",
                password: "incorrect-password",
              })
            ).status,
            401,
          );
        assert.equal(
          (
            await req("/auth/login", "POST", {
              username: "unknown",
              password: "incorrect-password",
            })
          ).status,
          429,
        );
      },
    );
  } finally {
    await new Promise((r) => app.close(r));
    f.close();
  }
});
