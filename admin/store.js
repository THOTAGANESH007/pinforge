'use strict';
/* Where the admin keeps its data. Everything is a small JSON document with a kind and an id (users, sessions, invites, courses,
   articles, versions, project flags, activity log). Two places can hold them, with the same calls:
     - PostgreSQL (Neon), when DATABASE_URL is set: one table, pf_docs(kind, id, data jsonb). Kept across restarts and redeploys.
     - a JSON file, when it is not: fine on a laptop, but on Render's free plan the file is lost at every redeploy. */
const fs = require('fs'), fsp = require('fs/promises'), path = require('path'), os = require('os');

class FileStore {
  constructor(file) { this.file = file; this.kind = 'file'; this.db = {}; this.q = Promise.resolve(); }
  async init() {
    try { this.db = JSON.parse(await fsp.readFile(this.file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; this.db = {}; }
    await fsp.mkdir(path.dirname(this.file), { recursive: true });
  }
  save() {   // one write at a time; write a new file and rename it, so a crash never leaves half a file
    this.q = this.q.then(async () => { const t = this.file + '.tmp'; await fsp.writeFile(t, JSON.stringify(this.db)); await fsp.rename(t, this.file); }).catch(e => console.error('store save failed:', e.message));
    return this.q;
  }
  async get(kind, id) { const k = this.db[kind]; return k && k[id] ? JSON.parse(JSON.stringify(k[id])) : null; }
  async put(kind, id, data) { (this.db[kind] = this.db[kind] || {})[id] = JSON.parse(JSON.stringify(data)); await this.save(); return data; }
  async del(kind, id) { if (this.db[kind]) delete this.db[kind][id]; await this.save(); }
  async list(kind) { return Object.entries(this.db[kind] || {}).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([id, data]) => ({ id, data: JSON.parse(JSON.stringify(data)) })); }
  async close() { await this.q; }
}

class PgStore {
  constructor(url) { this.url = url; this.kind = 'postgres'; }
  async init() {
    const { Pool } = require('pg');
    this.pool = new Pool({ connectionString: this.url, max: 4, idleTimeoutMillis: 30000, connectionTimeoutMillis: 15000 });
    this.pool.on('error', e => console.error('database connection error:', e.message));
    await this.pool.query(`CREATE TABLE IF NOT EXISTS pf_docs (kind text NOT NULL, id text NOT NULL, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (kind, id))`);
  }
  async get(kind, id) { const r = await this.pool.query('SELECT data FROM pf_docs WHERE kind = $1 AND id = $2', [kind, id]); return r.rows[0] ? r.rows[0].data : null; }
  async put(kind, id, data) {
    await this.pool.query('INSERT INTO pf_docs (kind, id, data, updated_at) VALUES ($1, $2, $3, now()) ON CONFLICT (kind, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()', [kind, id, JSON.stringify(data)]);
    return data;
  }
  async del(kind, id) { await this.pool.query('DELETE FROM pf_docs WHERE kind = $1 AND id = $2', [kind, id]); }
  async list(kind) { const r = await this.pool.query('SELECT id, data FROM pf_docs WHERE kind = $1 ORDER BY id', [kind]); return r.rows; }
  async close() { await this.pool.end(); }
}

// the store, opened and ready (the file read, or the database table made)
async function open(env = process.env) {
  const s = env.DATABASE_URL ? new PgStore(env.DATABASE_URL) : new FileStore(env.PF_DATA_FILE || path.join(os.tmpdir(), 'pinforge-admin', 'store.json'));
  await s.init();
  return s;
}
module.exports = { open, FileStore, PgStore };
