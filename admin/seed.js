'use strict';
/* First start with a new database (and every start after it): put in what is missing.
   - the courses of site/courses.json: new ones are added; a course nobody has edited in the admin follows the file (an admin edit
     stamps updatedBy with the editor's email, and from then on the admin's version stays);
   - the lessons written in content/<course>/<lesson>.md: new ones are added; a lesson nobody has edited in the admin follows its file;
   - the admin account (ADMIN_EMAIL), its first password from ADMIN_PASSWORD, or else a one-time setup link printed in the log. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SEC = require('./sections.js'), AUTH = require('./auth.js');
const ROOT = path.join(__dirname, '..');
const DEFAULT_ADMIN = 'akashrommala@gmail.com';

// PF_CONTENT_SKIP (tests only): lesson ids to treat as not written, so a test can write them itself through the admin
const SKIP = new Set(String(process.env.PF_CONTENT_SKIP || '').split(',').map(s => s.trim()).filter(Boolean));
function repoLessons() {
  const dir = path.join(ROOT, 'content'), out = [];
  if (!fs.existsSync(dir)) return out;
  for (const c of fs.readdirSync(dir)) {
    const d = path.join(dir, c); if (!fs.statSync(d).isDirectory()) continue;
    for (const f of fs.readdirSync(d).sort()) if (f.endsWith('.md')) {
      const text = fs.readFileSync(path.join(d, f), 'utf8'), { meta, body } = SEC.parseFile(text);
      if (!meta.id || SKIP.has(meta.id)) continue;
      out.push({ id: meta.id, course: meta.course || c, meta, sections: SEC.sortArticle(body).sections, hash: crypto.createHash('sha256').update(text).digest('hex').slice(0, 16) });
    }
  }
  return out;
}

// the same value whatever order its keys come back in (PostgreSQL's jsonb does not keep key order)
function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v);
}

async function seed(store, env = process.env, log = console.log) {
  const now = new Date().toISOString();
  // courses
  const have = new Map((await store.list('course')).map(r => [r.id, r.data]));
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/courses.json'), 'utf8'));
  let order = 0;
  for (const c of data.courses) {
    order++;
    const doc = Object.assign({}, c, { order }), cur = have.get(c.slug);
    if (!cur) { await store.put('course', c.slug, doc); continue; }
    if (cur.updatedBy && cur.updatedBy !== 'repository') continue;     // edited in the admin: the admin's version stays
    const mine = Object.assign({}, cur); delete mine.updated; delete mine.updatedBy;
    if (stable(mine) !== stable(doc)) { await store.put('course', c.slug, doc); log('course ' + c.slug + ' updated from site/courses.json'); }
  }
  // lessons written in the repository
  for (const L of repoLessons()) {
    const cur = await store.get('article', L.id);
    if (cur && (cur.editedInAdmin || cur.repoHash === L.hash)) continue;
    const doc = Object.assign({}, cur || {}, {
      id: L.id, course: L.course, sections: L.sections, video: L.meta.video || (cur && cur.video) || '',
      status: cur ? cur.status : (['draft', 'review', 'published', 'hidden'].includes(L.meta.status) ? L.meta.status : 'review'),
      writer: (cur && cur.writer) || L.meta.writer || 'PinForge team', repoHash: L.hash, source: 'repo', editedInAdmin: false,
      circuit: L.meta.circuit || '', baud: +L.meta.baud || 0,
      seoTitle: L.meta.seo_title || (cur && cur.seoTitle) || '', description: L.meta.description || (cur && cur.description) || '',
      codeOk: L.meta.tested ? { ok: true, at: L.meta.tested, by: 'PinForge tests', log: 'Built and run by tests/t_lessons.js' } : (cur && cur.codeOk) || null,
      ranOk: !!L.meta.tested || !!(cur && cur.ranOk), updated: now, updatedBy: 'repository',
    });
    await store.put('article', L.id, doc);
  }
  // the admin account
  const email = String(env.ADMIN_EMAIL || DEFAULT_ADMIN).trim().toLowerCase();
  let u = await store.get('user', email);
  if (!u) u = await store.put('user', email, { email, name: email.split('@')[0], role: 'admin', status: 'active', pass: '', created: now });
  if (u.role !== 'admin' || u.status !== 'active') { u.role = 'admin'; u.status = 'active'; await store.put('user', email, u); }   // the owner can never be locked out
  // ADMIN_PASSWORD sets the first password only; with ADMIN_PASSWORD_RESET=1 it replaces a forgotten one (then remove both on Render)
  if (env.ADMIN_PASSWORD && (!u.pass || env.ADMIN_PASSWORD_RESET === '1')) {
    const bad = AUTH.passwordProblem(env.ADMIN_PASSWORD);
    if (bad) log('ADMIN_PASSWORD is not used: ' + bad);
    else { u.pass = await AUTH.hashPassword(env.ADMIN_PASSWORD); await store.put('user', email, u); log('Admin password set from ADMIN_PASSWORD for ' + email); }
    if (u.pass && env.ADMIN_PASSWORD_RESET === '1') for (const r of await store.list('session')) if (r.data.email === email) await store.del('session', r.id);
  }
  let setupToken = null;
  if (!u.pass) {
    setupToken = AUTH.newToken();
    await store.put('setup', 'admin', { email, tokenId: AUTH.tokenId(setupToken), expires: Date.now() + 24 * 3600 * 1000 });
    log('Admin setup: open /admin/#setup=' + setupToken + ' on this site within 24 hours to choose the password for ' + email);
  }
  return { adminEmail: email, setupToken };
}
module.exports = { seed, repoLessons, DEFAULT_ADMIN };
