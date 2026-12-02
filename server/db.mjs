import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, readFileSync, chmodSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const now = () => new Date().toISOString();
export function openDatabase(path) {
  if (path !== ":memory:")
    mkdirSync(dirname(resolve(path)), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  if (path !== ":memory:") chmodSync(path, 0o600);
  db.exec(
    "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=10000;",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)",
  );
  for (const file of readdirSync(resolve(root, "migrations"))
    .filter((f) => /^\d+.*\.sql$/.test(f))
    .sort()) {
    const version = Number(file.split("_")[0]);
    if (
      !db
        .prepare("SELECT 1 FROM schema_migrations WHERE version=?")
        .get(version)
    ) {
      db.exec("BEGIN IMMEDIATE");
      try {
        db.exec(readFileSync(resolve(root, "migrations", file), "utf8"));
        db.prepare("INSERT INTO schema_migrations VALUES (?,?)").run(
          version,
          now(),
        );
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    }
  }
  return db;
}
export function transaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
export const insert = (db, table, data) => {
  const keys = Object.keys(data);
  return Number(
    db
      .prepare(
        `INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`,
      )
      .run(...Object.values(data)).lastInsertRowid,
  );
};
export function update(db, table, id, data) {
  const keys = Object.keys(data);
  db.prepare(
    `UPDATE ${table} SET ${keys.map((k) => `${k}=?`).join(",")} WHERE id=?`,
  ).run(...Object.values(data), id);
}
export function audit(
  db,
  actor,
  action,
  type,
  id,
  reason = null,
  metadata = {},
) {
  insert(db, "audit_events", {
    actor_id: actor?.id ?? null,
    action,
    resource_type: type,
    resource_id: String(id ?? ""),
    reason,
    metadata: JSON.stringify(metadata),
    occurred_at: now(),
  });
}
