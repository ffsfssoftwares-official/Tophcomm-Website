// A tiny stand-in for Cloudflare D1 built on sql.js (real SQLite, including window functions), so the analytics SQL is tested for real.
import initSqlJs from "sql.js";
const SQL = await initSqlJs();
export function makeD1(migrationSql) {
  const db = new SQL.Database();
  db.run(migrationSql);
  const norm = (a) => a.map((v) => (v === undefined ? null : v));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, norm(a)),
    async all() { const s = db.prepare(sql); try { s.bind(args); const results = []; while (s.step()) results.push(s.getAsObject()); return { results, success: true, meta: {} }; } finally { s.free(); } },
    async first(col) { const r = (await this.all()).results[0] ?? null; return r && col ? r[col] : r; },
    async run() { db.run(sql, args); return { success: true, meta: { changes: db.getRowsModified() } }; },
  });
  return {
    prepare: (sql) => stmt(sql),
    async batch(list) { const out = []; for (const s of list) out.push(await s.all()); return out; },
    _rows: (sql, ...a) => { const s = db.prepare(sql); s.bind(a); const r = []; while (s.step()) r.push(s.getAsObject()); s.free(); return r; },
    _run: (sql, ...a) => db.run(sql, a),
  };
}
