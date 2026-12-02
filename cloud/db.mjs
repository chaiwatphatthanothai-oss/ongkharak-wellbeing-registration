// SQLite compatibility adapter for the Apps Script V8 runtime (sql.js asm.js).
export const now = () => new Date().toISOString();
export class Database {
  constructor(SQL, bytes) { this.raw = new SQL.Database(bytes); this.raw.run('PRAGMA foreign_keys=ON'); }
  exec(sql) { this.raw.run(sql); }
  prepare(sql) {
    const db = this.raw;
    const all = (...args) => {
      const stmt = db.prepare(sql);
      try { stmt.bind(args.map(x => x === undefined ? null : x)); const rows = []; while (stmt.step()) rows.push(stmt.getAsObject()); return rows; }
      finally { stmt.free(); }
    };
    return { all, get: (...args) => all(...args)[0], run: (...args) => {
      const stmt = db.prepare(sql);
      try { stmt.run(args.map(x => x === undefined ? null : x)); }
      finally { stmt.free(); }
      return { changes: db.getRowsModified(), lastInsertRowid: db.exec('SELECT last_insert_rowid()')[0].values[0][0] };
    }};
  }
  export() { return this.raw.export(); }
  close() { this.raw.close(); }
}
export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}
export const insert = (db, table, data) => {
  const keys = Object.keys(data);
  return Number(db.prepare(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...Object.values(data)).lastInsertRowid);
};
export function update(db, table, id, data) { const keys = Object.keys(data); db.prepare(`UPDATE ${table} SET ${keys.map(k => `${k}=?`).join(',')} WHERE id=?`).run(...Object.values(data), id); }
export function audit(db, actor, action, type, id, reason = null, metadata = {}) {
  insert(db, 'audit_events', { actor_id: actor?.id ?? null, action, resource_type: type, resource_id: String(id ?? ''), reason, metadata: JSON.stringify(metadata), occurred_at: now() });
}
