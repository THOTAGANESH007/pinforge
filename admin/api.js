'use strict';
/* The admin's web API, under /admin/api/. Every answer is JSON. Signing in sets an HttpOnly cookie that only /admin sees.
   Changes need the header "X-PF-Admin: 1" (a page on another site cannot send it) and a session whose role allows the change:
     writer  writes and edits lessons and sends them for review
     editor  also publishes and hides lessons, edits courses and reviews Community projects
     admin   also deletes, manages the team and sees the activity log */
const AUTH = require('./auth.js'), SEC = require('./sections.js'), MD = require('./md.js'), CIRCUIT = require('./circuit.js');
const fs = require('fs'), path = require('path');
// protected videos packed by tools/pack-video.js (media/<name>/meta.json): a lesson's video can be one of them, by name
const VIDEO_NAME = /^[a-z0-9][a-z0-9-]{0,40}$/;
function protectedVideos() {
  const dir = process.env.PF_VIDEO_DIR || path.join(__dirname, '..', 'media');
  let names = []; try { names = fs.readdirSync(dir).filter(n => VIDEO_NAME.test(n)).sort(); } catch (e) { return []; }
  return names.map(id => { try { const m = JSON.parse(fs.readFileSync(path.join(dir, id, 'meta.json'), 'utf8')); return { id, title: m.title || id, secs: Math.round(m.segs.reduce((a, x) => a + x.d, 0)) }; } catch (e) { return null; } }).filter(Boolean);
}
const COOKIE = 'pf_admin', SHORT = 12 * 3600 * 1000, LONG = 30 * 24 * 3600 * 1000, INVITE_DAYS = 7;
const STATUSES = ['draft', 'review', 'published', 'hidden'];
const BATCHES = {   // the writing plan of the LPC1768 course (curriculum doc): module numbers, and single lessons
  lpc1768: [
    { n: 1, label: 'Modules 0, 1 and 2: the free beginner path', modules: [0, 1, 2] },
    { n: 2, label: 'Module 3 and one core lesson per peripheral', modules: [3], lessons: ['4.3', '5.3', '6.3', '7.2', '8.2', '9.3', '10.5', '11.4'] },
    { n: 3, label: 'The rest of Modules 4 to 11', modules: [4, 5, 6, 7, 8, 9, 10, 11], exceptLessons: ['4.3', '5.3', '6.3', '7.2', '8.2', '9.3', '10.5', '11.4'] },
    { n: 4, label: 'Modules 12, 13 and 14: advanced and projects', modules: [12, 13, 14] },
  ],
};

function createAdmin({ store, site, compile, examples, shared, log = console.log }) {
  const signins = new AUTH.Limiter(8, 15 * 60 * 1000), invites = new AUTH.Limiter(30, 60 * 60 * 1000);
  const now = () => new Date().toISOString();
  const lower = s => String(s || '').trim().toLowerCase();
  const isEmail = s => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(s) && s.length <= 254;
  const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
  const audit = (by, action, target, detail) => store.put('audit', Date.now().toString(36).padStart(9, '0') + '-' + Math.random().toString(36).slice(2, 7), { at: now(), by, action, target, detail: detail || '' });
  const publicUser = u => ({ email: u.email, name: u.name || '', role: u.role, status: u.status, created: u.created || '', lastActive: u.lastActive || '' });

  // ---------- plumbing ----------
  const send = (res, code, obj, extra) => {
    res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' }, extra || {}));
    res.end(JSON.stringify(obj));
  };
  const fail = (res, code, msg) => send(res, code, { ok: false, error: msg });
  function readBody(req, max = 2 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      let b = '', big = false;
      req.on('data', c => { b += c; if (b.length > max) { big = true; req.destroy(); } });
      req.on('end', () => { if (big) return reject(new Error('too big')); try { resolve(b ? JSON.parse(b) : {}); } catch (e) { reject(new Error('bad json')); } });
      req.on('error', reject); req.on('close', () => big && reject(new Error('too big')));
    });
  }
  const cookies = req => Object.fromEntries(String(req.headers.cookie || '').split(';').map(x => x.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
  const https = req => req.headers['x-forwarded-proto'] === 'https' || !!(req.socket && req.socket.encrypted);
  const setCookie = (req, token, ms) => `${COOKIE}=${token}; Path=/admin; HttpOnly; SameSite=Strict${https(req) ? '; Secure' : ''}${ms ? '; Max-Age=' + Math.floor(ms / 1000) : ''}`;
  const clearCookie = req => `${COOKIE}=; Path=/admin; HttpOnly; SameSite=Strict${https(req) ? '; Secure' : ''}; Max-Age=0`;
  const ipOf = req => String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();
  const origin = req => `${https(req) ? 'https' : 'http'}://${req.headers.host}`;

  async function sessionUser(req) {
    const t = cookies(req)[COOKIE]; if (!t || t.length > 100) return null;
    const sid = AUTH.tokenId(t), s = await store.get('session', sid);
    if (!s || s.expires < Date.now()) { if (s) await store.del('session', sid); return null; }
    const u = await store.get('user', s.email);
    if (!u || u.status !== 'active') return null;
    if (!u.lastActive || Date.now() - Date.parse(u.lastActive) > 5 * 60 * 1000) { u.lastActive = now(); await store.put('user', u.email, u); }
    return Object.assign(u, { sid });
  }
  async function startSession(req, res, u, keep) {
    const t = AUTH.newToken(), ms = keep ? LONG : SHORT;
    await store.put('session', AUTH.tokenId(t), { email: u.email, created: now(), expires: Date.now() + ms, ip: ipOf(req), ua: clip(req.headers['user-agent'], 200) });
    u.lastActive = now(); await store.put('user', u.email, u);
    return setCookie(req, t, keep ? ms : 0);
  }

  // ---------- course data helpers ----------
  const courses = async () => (await store.list('course')).map(r => r.data).sort((a, b) => (a.order || 0) - (b.order || 0));
  const modulesOf = c => (c.parts || []).flatMap(p => p.modules);
  function findLesson(cs, id) {
    for (const c of cs) for (const m of modulesOf(c)) for (const L of m.lessons) if ((L.id || `${c.slug}-${String(L.n).replace('.', '-')}`) === id) return { c, m, L };
    return null;
  }
  const codeOf = sections => { const m = String((sections || {}).code || '').match(/```\s*(?:c|h)?\s*\n([\s\S]*?)```/); return m ? m[1] : ''; };
  function summary(a) {
    const s = a.sections || {};
    return { filled: SEC.KEYS.filter(k => (s[k] || '').trim()).length, words: SEC.KEYS.reduce((n, k) => n + SEC.words(s[k]), 0), hasCode: !!codeOf(s) };
  }
  // what stops a lesson from going live
  function publishProblems(a) {
    const out = [], sm = summary(a);
    if (sm.filled < SEC.KEYS.length) out.push(`Only ${sm.filled} of ${SEC.KEYS.length} sections are filled in.`);
    if (sm.hasCode && !(a.codeOk && a.codeOk.ok)) out.push('The code has not been built successfully yet. Press "Build the code".');
    if (sm.hasCode && !a.ranOk) out.push('Tick "Code built and run in PinForge" after running it in the simulator.');
    return out;
  }
  const scheduleSite = () => { if (site) site.schedule(); };
  const boardOf = c => String(c.slug).startsWith('stm32') ? 'bluepill' : 'lpc1768';
  function simLesson(id, f, a) {
    let circuit = null; try { circuit = a.circuit ? CIRCUIT.parse(a.circuit, boardOf(f.c)) : null; } catch (e) {}
    return { id, n: f.L.n, title: f.L.title, board: boardOf(f.c), circuit, code: codeOf(a.sections), baud: a.baud || 0 };
  }

  // ---------- routes ----------
  const R = [];
  const route = (method, re, need, fn) => R.push({ method, re, need, fn });

  // who am I (also tells the sign-in page whether the first-time setup is waiting)
  route('GET', /^\/session$/, null, async (req, res, u) => {
    const setup = await store.get('setup', 'admin');
    send(res, 200, { ok: true, user: u ? publicUser(u) : null, setupWaiting: !!(setup && setup.expires > Date.now()), store: store.kind });
  });
  route('POST', /^\/login$/, null, async (req, res, u, b) => {
    const email = lower(b.email), ip = ipOf(req);
    if (signins.blocked('ip:' + ip) || signins.blocked('em:' + email)) return fail(res, 429, 'Too many tries. Wait 15 minutes and try again.');
    const user = isEmail(email) ? await store.get('user', email) : null;
    const good = user && user.status === 'active' && user.pass && await AUTH.checkPassword(String(b.password || ''), user.pass);
    if (!good) { signins.hit('ip:' + ip); signins.hit('em:' + email); return fail(res, 401, 'That email and password do not match.'); }
    signins.clear('em:' + email);
    const c = await startSession(req, res, user, !!b.keep);
    await audit(user.email, 'signed in', '', '');
    send(res, 200, { ok: true, user: publicUser(user) }, { 'Set-Cookie': c });
  });
  route('POST', /^\/logout$/, null, async (req, res, u) => {
    if (u) { await store.del('session', u.sid); }
    send(res, 200, { ok: true }, { 'Set-Cookie': clearCookie(req) });
  });
  // first password of the admin, from the one-time link in the server log
  route('POST', /^\/setup$/, null, async (req, res, u, b) => {
    if (signins.blocked('ip:' + ipOf(req))) return fail(res, 429, 'Too many tries. Wait 15 minutes and try again.');
    const s = await store.get('setup', 'admin');
    if (!s || s.expires < Date.now() || s.tokenId !== AUTH.tokenId(b.token || '')) { signins.hit('ip:' + ipOf(req)); return fail(res, 400, 'This setup link has expired or is wrong. Restart the server for a new one, or set ADMIN_PASSWORD on Render.'); }
    const bad = AUTH.passwordProblem(b.password); if (bad) return fail(res, 400, bad);
    const user = await store.get('user', s.email);
    user.pass = await AUTH.hashPassword(b.password); user.name = clip(b.name, 80) || user.name; user.status = 'active';
    await store.put('user', user.email, user); await store.del('setup', 'admin');
    const c = await startSession(req, res, user, false);
    await audit(user.email, 'set the admin password', '', '');
    send(res, 200, { ok: true, user: publicUser(user) }, { 'Set-Cookie': c });
  });
  // invite links: look one up, then accept it with a name and a password
  route('GET', /^\/invite\/([\w-]{20,100})$/, null, async (req, res, u, b, m) => {
    if (invites.blocked(ipOf(req))) return fail(res, 429, 'Too many tries. Wait an hour and try again.');
    const inv = await store.get('invite', AUTH.tokenId(m[1]));
    if (!inv || inv.expires < Date.now()) { invites.hit(ipOf(req)); return fail(res, 404, 'This invite link has expired or was already used. Ask your admin for a new one.'); }
    send(res, 200, { ok: true, email: inv.email, role: inv.role });
  });
  route('POST', /^\/invite\/([\w-]{20,100})$/, null, async (req, res, u, b, m) => {
    const id = AUTH.tokenId(m[1]), inv = await store.get('invite', id);
    if (!inv || inv.expires < Date.now()) { invites.hit(ipOf(req)); return fail(res, 404, 'This invite link has expired or was already used. Ask your admin for a new one.'); }
    const bad = AUTH.passwordProblem(b.password); if (bad) return fail(res, 400, bad);
    const name = clip(String(b.name || '').trim(), 80); if (!name) return fail(res, 400, 'Please type your name.');
    const user = (await store.get('user', inv.email)) || { email: inv.email, created: now() };
    Object.assign(user, { name, role: inv.role, status: 'active', pass: await AUTH.hashPassword(b.password) });
    await store.put('user', user.email, user); await store.del('invite', id);
    const c = await startSession(req, res, user, false);
    await audit(user.email, 'joined the team', user.email, 'as ' + user.role);
    send(res, 200, { ok: true, user: publicUser(user) }, { 'Set-Cookie': c });
  });

  // ---------- signed in ----------
  route('GET', /^\/dashboard$/, 'any', async (req, res, u) => {
    const cs = await courses(), arts = Object.fromEntries((await store.list('article')).map(r => [r.id, r.data]));
    const lpc = cs.find(c => c.slug === 'lpc1768'), all = lpc ? modulesOf(lpc).flatMap(m => m.lessons.map(L => ({ L, m }))) : [];
    const st = L => (arts[L.id] || {}).status || '';
    const plan = (BATCHES.lpc1768 || []).map(B => {
      const ls = all.filter(({ L, m }) => (B.modules.includes(m.n) && !(B.exceptLessons || []).includes(L.n)) || (B.lessons || []).includes(L.n)).map(x => x.L);
      return { n: B.n, label: B.label, planned: ls.length, written: ls.filter(L => st(L)).length, published: ls.filter(L => st(L) === 'published').length };
    });
    const list = Object.values(arts);
    const flags = (await store.list('project')).map(r => r.data);
    const recent = (await store.list('audit')).slice(-8).reverse().map(r => r.data);
    send(res, 200, { ok: true, store: store.kind,
      lessons: { planned: all.length, published: all.filter(({ L }) => st(L) === 'published').length },
      drafts: list.filter(a => a.status === 'draft').length, review: list.filter(a => a.status === 'review').length,
      reviewList: Object.entries(arts).filter(([, a]) => a.status === 'review').slice(0, 6).map(([id]) => { const f = findLesson(cs, id); return f ? { id, n: f.L.n, title: f.L.title } : { id, n: '', title: id }; }),
      courses: cs.length, projects: examples().length, hiddenProjects: flags.filter(f => f.hidden).length,
      team: (await store.list('user')).filter(r => r.data.status !== 'disabled').length, plan, recent, siteRenderedAt: site ? site.renderedAt : 0, siteError: site ? site.lastError : null });
  });

  // lessons of a course, with the state of their article
  route('GET', /^\/articles$/, 'any', async (req, res, u, b, m, url) => {
    const cs = await courses(), slug = url.searchParams.get('course') || 'lpc1768', c = cs.find(x => x.slug === slug);
    if (!c) return fail(res, 404, 'No such course.');
    const arts = Object.fromEntries((await store.list('article')).map(r => [r.id, r.data]));
    const rows = modulesOf(c).flatMap(mo => mo.lessons.map(L => {
      const id = L.id || `${c.slug}-${String(L.n).replace('.', '-')}`, a = arts[id];
      return { id, n: L.n, title: L.title, type: L.type, module: mo.n, moduleTitle: mo.title, free: !!mo.free, status: a ? a.status : 'none', writer: a ? a.writer || '' : '', updated: a ? a.updated || '' : '', video: !!(a && a.video), filled: a ? summary(a).filled : 0 };
    }));
    send(res, 200, { ok: true, course: { slug: c.slug, title: c.title }, courses: cs.map(x => ({ slug: x.slug, title: x.title })), rows });
  });
  route('GET', /^\/articles\/([\w-]{1,80})$/, 'any', async (req, res, u, b, m) => {
    const cs = await courses(), f = findLesson(cs, m[1]);
    if (!f) return fail(res, 404, 'No such lesson.');
    const a = await store.get('article', m[1]);
    const versions = (await store.list('version')).filter(r => r.data.article === m[1]).length;
    send(res, 200, { ok: true, lesson: { id: m[1], n: f.L.n, title: f.L.title, type: f.L.type, minutes: f.L.minutes, course: f.c.slug, courseTitle: f.c.title, module: f.m.n, moduleTitle: f.m.title, free: !!f.m.free, url: `/courses/${f.c.slug}/${f.m.slug}/${String(f.L.n).replace('.', '-')}/` },
      sectionsList: SEC.SECTIONS.map(s => ({ key: s.key, title: s.title })), article: a, versions, problems: a ? publishProblems(a) : [], videos: protectedVideos() });
  });
  route('PUT', /^\/articles\/([\w-]{1,80})$/, 'article.write', async (req, res, u, b, m) => {
    const cs = await courses(), f = findLesson(cs, m[1]);
    if (!f) return fail(res, 404, 'No such lesson.');
    const cur = await store.get('article', m[1]);
    if (cur && cur.status === 'published' && !AUTH.can(u.role, 'article.publish')) return fail(res, 403, 'This lesson is published. Ask an editor to change it, or to send it back to you.');
    if (b.baseUpdated && cur && cur.updated && b.baseUpdated !== cur.updated) return fail(res, 409, `${cur.updatedBy || 'Someone'} saved this lesson after you opened it. Reload to see their changes; copy yours first.`);
    const sections = {}; for (const k of SEC.KEYS) sections[k] = clip((b.sections || {})[k], 60000);
    const codeChanged = !cur || codeOf(cur.sections) !== codeOf(sections);
    const a = Object.assign({}, cur || { id: m[1], course: f.c.slug, status: 'draft', writer: u.name || u.email, created: now() }, {
      sections, video: clip(b.video, 300).trim(), seoTitle: clip(b.seoTitle, 120), description: clip(b.description, 300),
      circuit: clip(b.circuit === undefined ? (cur && cur.circuit) || '' : b.circuit, 600).trim(), baud: [0, 9600, 19200, 38400, 57600, 115200].includes(+b.baud) ? +b.baud : (cur && cur.baud) || 0,
      updated: now(), updatedBy: u.name || u.email, editedInAdmin: true,
    });
    if (codeChanged) { a.codeOk = null; a.ranOk = false; }
    if (typeof b.ranOk === 'boolean' && !codeChanged) a.ranOk = b.ranOk;
    if (a.video && !MD.safeUrl(a.video) && !protectedVideos().some(v => v.id === a.video))
      return fail(res, 400, VIDEO_NAME.test(a.video) ? `There is no protected video called "${a.video}".` : 'The video must be a link starting with https:// or the name of a protected video.');
    if (a.circuit) { try { CIRCUIT.parse(a.circuit, boardOf(f.c)); } catch (e) { return fail(res, 400, 'Circuit: ' + e.message); } }
    await store.put('article', m[1], a);
    await store.put('version', `${m[1]}~${Date.now().toString(36)}`, { article: m[1], sections, by: u.name || u.email, at: a.updated, status: a.status });
    await audit(u.email, 'saved a lesson', `${f.L.n} ${f.L.title}`, '');
    if (a.status === 'published') scheduleSite();
    send(res, 200, { ok: true, article: a, problems: publishProblems(a) });
  });
  route('POST', /^\/articles\/([\w-]{1,80})\/status$/, 'article.write', async (req, res, u, b, m) => {
    const cs = await courses(), f = findLesson(cs, m[1]); if (!f) return fail(res, 404, 'No such lesson.');
    const a = await store.get('article', m[1]); if (!a) return fail(res, 404, 'This lesson has no text yet.');
    const to = b.status; if (!STATUSES.includes(to)) return fail(res, 400, 'Unknown status.');
    const writerMove = (a.status === 'draft' && to === 'review') || (a.status === 'review' && to === 'draft');
    if (!writerMove && !AUTH.can(u.role, 'article.publish')) return fail(res, 403, 'Only an editor or admin can publish, hide or send back lessons.');
    if (to === 'published') { const p = publishProblems(a); if (p.length) return fail(res, 400, p.join(' ')); a.reviewer = u.name || u.email; a.publishedAt = now(); }
    if (to === 'draft' && b.note) a.note = clip(b.note, 1000);
    a.status = to; a.statusAt = now(); await store.put('article', m[1], a);
    await audit(u.email, { review: 'sent for review', published: 'published', hidden: 'hid', draft: 'sent back to draft' }[to], `${f.L.n} ${f.L.title}`, clip(b.note, 200));
    scheduleSite();
    send(res, 200, { ok: true, article: a });
  });
  route('DELETE', /^\/articles\/([\w-]{1,80})$/, 'article.delete', async (req, res, u, b, m) => {
    const a = await store.get('article', m[1]); if (!a) return fail(res, 404, 'Nothing to delete.');
    await store.del('article', m[1]);
    await audit(u.email, 'deleted the text of a lesson', m[1], 'versions are kept');
    if (a.status === 'published') scheduleSite();
    send(res, 200, { ok: true });
  });
  route('GET', /^\/articles\/([\w-]{1,80})\/versions$/, 'any', async (req, res, u, b, m) => {
    const v = (await store.list('version')).filter(r => r.data.article === m[1]).reverse().slice(0, 50).map(r => ({ id: r.id, by: r.data.by, at: r.data.at, status: r.data.status, words: SEC.KEYS.reduce((n, k) => n + SEC.words(r.data.sections[k]), 0) }));
    send(res, 200, { ok: true, versions: v });
  });
  route('GET', /^\/versions\/([\w~-]{1,120})$/, 'any', async (req, res, u, b, m) => {
    const v = await store.get('version', m[1]); if (!v) return fail(res, 404, 'No such version.');
    send(res, 200, { ok: true, version: v });
  });
  // what the simulator loads for "Open in simulator" (?lesson=<id>&draft=1), also before the lesson is published
  route('GET', /^\/articles\/([\w-]{1,80})\/sim$/, 'any', async (req, res, u, b, m) => {
    const cs = await courses(), f = findLesson(cs, m[1]); if (!f) return fail(res, 404, 'No such lesson.');
    const a = (await store.get('article', m[1])) || {};
    send(res, 200, { ok: true, lesson: simLesson(m[1], f, a) });
  });
  // build the lesson's C code with the same compiler as the simulator
  route('POST', /^\/articles\/([\w-]{1,80})\/build$/, 'article.write', async (req, res, u, b, m) => {
    const a = await store.get('article', m[1]); if (!a) return fail(res, 404, 'Save the lesson first.');
    const src = codeOf(a.sections); if (!src) return fail(res, 400, 'The Code section has no ```c block to build.');
    const cs = await courses(), f = findLesson(cs, m[1]), target = f && boardOf(f.c) === 'bluepill' ? 'stm32f103' : 'lpc1768';
    const r = await compile(src, 'Os', target);
    a.codeOk = { ok: !!r.ok, at: now(), by: u.name || u.email, log: clip(r.log, 4000), size: r.size || 0 };
    await store.put('article', m[1], a);
    send(res, 200, { ok: true, build: a.codeOk, problems: publishProblems(a) });
  });
  // split a pasted article into the eight sections
  route('POST', /^\/sort$/, 'any', async (req, res, u, b) => send(res, 200, Object.assign({ ok: true }, SEC.sortArticle(clip(b.text, 400000)))));
  // the editor's preview: the same renderer as the website
  route('POST', /^\/preview$/, 'any', async (req, res, u, b) => {
    const s = {}; for (const k of SEC.KEYS) s[k] = clip((b.sections || {})[k], 60000);
    send(res, 200, { ok: true, html: SEC.SECTIONS.filter(x => s[x.key].trim()).map(x => `<h2>${MD.esc(x.title)}</h2>\n${MD.render(s[x.key])}`).join('\n') });
  });
  // publish every lesson of a course that waits in review and has nothing stopping it
  route('POST', /^\/publish-ready$/, 'article.publish', async (req, res, u, b) => {
    const slug = String(b.course || 'lpc1768'); let n = 0; const held = [];
    for (const { id, data: a } of await store.list('article')) {
      if (a.course !== slug || a.status !== 'review') continue;
      const p = publishProblems(a); if (p.length) { held.push({ id, why: p }); continue; }
      a.status = 'published'; a.reviewer = u.name || u.email; a.publishedAt = a.statusAt = now(); await store.put('article', id, a); n++;
    }
    if (n) { await audit(u.email, 'published lessons waiting for review', slug, n + ' lessons'); scheduleSite(); }
    send(res, 200, { ok: true, published: n, held });
  });

  // ---------- courses ----------
  route('GET', /^\/courses$/, 'any', async (req, res) => {
    const cs = await courses(), arts = Object.fromEntries((await store.list('article')).map(r => [r.id, r.data.status]));
    send(res, 200, { ok: true, courses: cs.map(c => ({ slug: c.slug, title: c.title, board: c.board, price: c.price, lessons: modulesOf(c).reduce((n, m) => n + m.lessons.length, 0) || c.lessons || 0,
      published: modulesOf(c).flatMap(m => m.lessons).filter(L => arts[L.id || `${c.slug}-${String(L.n).replace('.', '-')}`] === 'published').length, modules: modulesOf(c).length, hidden: !!c.hidden })) });
  });
  route('GET', /^\/courses\/([\w-]{1,60})$/, 'any', async (req, res, u, b, m) => {
    const c = await store.get('course', m[1]); if (!c) return fail(res, 404, 'No such course.');
    const arts = Object.fromEntries((await store.list('article')).map(r => [r.id, r.data.status]));
    send(res, 200, { ok: true, course: c, status: arts });
  });
  // save a course's modules and lessons (order, titles, free modules, new lessons). Lesson ids never change, so text stays with its lesson.
  route('PUT', /^\/courses\/([\w-]{1,60})$/, 'course.edit', async (req, res, u, b, m) => {
    const cur = await store.get('course', m[1]); if (!cur) return fail(res, 404, 'No such course.');
    const parts = Array.isArray(b.parts) ? b.parts : null; if (!parts) return fail(res, 400, 'No modules were sent.');
    const seen = new Set(), slugs = new Set(); let mi = 0;
    const first = Math.min(...modulesOf(cur).map(x => x.n).concat([1]));
    const clean = { parts: [] };
    for (const p of parts.slice(0, 20)) {
      const P = { title: clip(p.title, 80) || 'Part', modules: [] };
      for (const mo of (p.modules || []).slice(0, 60)) {
        const n = first + mi++;
        let slug = String(mo.slug || mo.title || 'module').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'module-' + n;
        while (slugs.has(slug)) slug += '-' + n; slugs.add(slug);
        const old = modulesOf(cur).find(x => x.slug === mo.slug) || {};
        const M = Object.assign({}, old, { n, slug, title: clip(mo.title, 120) || 'Module ' + n, free: !!mo.free, desc: clip(mo.desc, 400), lessons: [] });
        if (old.n !== undefined && old.n !== n) delete M.steps;   // a step plan lists lesson numbers, which change when lessons move
        let li = 0;
        for (const L of (mo.lessons || []).slice(0, 80)) {
          li++;
          let id = String(L.id || '').match(/^[\w-]{1,80}$/) ? L.id : `${cur.slug}-x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
          if (seen.has(id)) return fail(res, 400, 'The same lesson is in the course twice.');
          seen.add(id);
          const oldL = modulesOf(cur).flatMap(x => x.lessons).find(x => (x.id || `${cur.slug}-${String(x.n).replace('.', '-')}`) === id) || {};
          const nn = `${n}.${li}`;
          if (oldL.n && oldL.n !== nn) M.steps && delete M.steps;
          M.lessons.push(Object.assign({}, oldL, { id, n: nn, title: clip(L.title, 160) || 'New lesson', type: ['article', 'lab', 'video'].includes(L.type) ? L.type : 'article', minutes: Math.max(1, Math.min(240, +L.minutes || 10)) }));
        }
        P.modules.push(M);
      }
      clean.parts.push(P);
    }
    const c = Object.assign({}, cur, { parts: clean.parts, title: clip(b.title, 160) || cur.title, price: clip(b.price, 60) || cur.price, updated: now(), updatedBy: u.email });
    const all = modulesOf(c).flatMap(x => x.lessons);
    c.lessons = all.length || cur.lessons; c.labs = all.filter(L => L.type === 'lab').length || cur.labs;
    await store.put('course', m[1], c);
    await audit(u.email, 'changed a course', c.title, `${modulesOf(c).length} modules, ${all.length} lessons`);
    scheduleSite();
    send(res, 200, { ok: true, course: c });
  });

  // ---------- Community projects (the simulator's examples) ----------
  route('GET', /^\/projects$/, 'any', async (req, res) => {
    const flags = Object.fromEntries((await store.list('project')).map(r => [r.id, r.data]));
    send(res, 200, { ok: true, projects: examples().map(e => Object.assign({}, e, { hidden: !!(flags[e.id] || {}).hidden, featured: !!(flags[e.id] || {}).featured })) });
  });
  route('PUT', /^\/projects\/([\w-]{1,80})$/, 'project.review', async (req, res, u, b, m) => {
    const e = examples().find(x => x.id === m[1]); if (!e) return fail(res, 404, 'No such project.');
    const cur = (await store.get('project', m[1])) || {};
    const f = { hidden: typeof b.hidden === 'boolean' ? b.hidden : !!cur.hidden, featured: typeof b.featured === 'boolean' ? b.featured : !!cur.featured, updated: now(), by: u.email };
    await store.put('project', m[1], f);
    await audit(u.email, f.hidden ? 'hid a Community project' : 'changed a Community project', e.title, f.featured ? 'featured' : '');
    scheduleSite();
    send(res, 200, { ok: true, project: Object.assign({}, e, f) });
  });

  // ---------- projects students shared on the Community page (admin/accounts.js keeps them): the team can hide one ----------
  route('GET', /^\/shared$/, 'any', async (req, res) => send(res, 200, { ok: true, projects: shared ? await shared.list() : [] }));
  route('PUT', /^\/shared\/([a-f0-9]{12})$/, 'project.review', async (req, res, u, b, m) => {
    if (!shared) return fail(res, 404, 'No such project.');
    const p = await shared.hide(m[1], !!b.hidden); if (!p) return fail(res, 404, 'No such project.');
    await audit(u.email, p.hidden ? 'hid a shared student project' : 'showed a shared student project again', p.title, p.author);
    send(res, 200, { ok: true, project: p });
  });

  // ---------- students: who has an account, and how far they got (admins only: it shows email addresses) ----------
  route('GET', /^\/students$/, 'students.view', async (req, res) => {
    const prog = Object.fromEntries((await store.list('progress')).map(r => [r.id, r.data || {}]));
    const projs = Object.fromEntries((await store.list('sprojs')).map(r => [r.id, r.data || {}]));
    const list = (await store.list('student')).map(({ id, data: s }) => {
      const d = (prog[id] || {}).doc || {}, lessons = Object.values(d.lessons || {}).reduce((a, x) => a + (Array.isArray(x) ? x.length : 0), 0);
      const pl = (projs[id] || {}).list || [];
      return { name: s.name || '', email: s.email, google: !!s.google, password: !!s.pass, created: s.created, lastActive: s.lastActive || s.created,
        lessons, labs: (d.solved || []).length, practice: Object.keys((d.practice || {}).solved || {}).length, projects: pl.length, shared: pl.filter(x => x.shared).length };
    }).sort((a, b) => String(b.lastActive).localeCompare(String(a.lastActive)));
    send(res, 200, { ok: true, students: list });
  });

  // ---------- messages from the Contact page (admin/accounts.js keeps them as kind 'msg'; admins only: they hold email addresses) ----------
  route('GET', /^\/messages$/, 'messages.view', async (req, res) => {
    const list = (await store.list('msg')).map(({ id, data: m }) => Object.assign({ id }, m)).sort((a, b) => String(b.created).localeCompare(String(a.created)));
    send(res, 200, { ok: true, messages: list.slice(0, 1000) });
  });
  route('PUT', /^\/messages\/([a-z0-9]{6,20})$/, 'messages.view', async (req, res, u, b, m) => {
    const msg = await store.get('msg', m[1]); if (!msg) return fail(res, 404, 'No such message.');
    msg.done = !!b.done; await store.put('msg', m[1], msg);
    send(res, 200, { ok: true, message: Object.assign({ id: m[1] }, msg) });
  });
  route('DELETE', /^\/messages\/([a-z0-9]{6,20})$/, 'messages.view', async (req, res, u, b, m) => {
    if (!(await store.get('msg', m[1]))) return fail(res, 404, 'No such message.');
    await store.del('msg', m[1]); await audit(u.email, 'deleted a contact message', m[1], '');
    send(res, 200, { ok: true });
  });

  // ---------- team ----------
  route('GET', /^\/team$/, 'any', async (req, res, u) => {
    const users = (await store.list('user')).map(r => publicUser(r.data));
    const inv = AUTH.can(u.role, 'team.manage') ? (await store.list('invite')).map(r => ({ id: r.id, email: r.data.email, role: r.data.role, expires: r.data.expires, by: r.data.by })).filter(x => x.expires > Date.now()) : [];
    send(res, 200, { ok: true, users, invites: inv, roles: AUTH.ROLES, can: AUTH.CAN });
  });
  route('POST', /^\/team\/invite$/, 'team.manage', async (req, res, u, b) => {
    const email = lower(b.email), role = AUTH.ROLES.includes(b.role) ? b.role : 'writer';
    if (!isEmail(email)) return fail(res, 400, 'Type a full email address.');
    const ex = await store.get('user', email); if (ex && ex.status === 'active' && ex.pass) return fail(res, 400, 'This person is already on the team.');
    for (const r of await store.list('invite')) if (r.data.email === email) await store.del('invite', r.id);   // one live link per person
    const t = AUTH.newToken();
    await store.put('invite', AUTH.tokenId(t), { email, role, by: u.email, created: now(), expires: Date.now() + INVITE_DAYS * 24 * 3600 * 1000 });
    if (!ex) await store.put('user', email, { email, name: '', role, status: 'invited', pass: '', created: now() });
    await audit(u.email, 'invited', email, 'as ' + role);
    send(res, 200, { ok: true, link: `${origin(req)}/admin/#invite=${t}`, days: INVITE_DAYS });
  });
  route('DELETE', /^\/team\/invite\/([a-f0-9]{64})$/, 'team.manage', async (req, res, u, b, m) => {
    const inv = await store.get('invite', m[1]); if (!inv) return fail(res, 404, 'No such invite.');
    await store.del('invite', m[1]);
    const usr = await store.get('user', inv.email); if (usr && usr.status === 'invited') await store.del('user', inv.email);
    await audit(u.email, 'cancelled an invite', inv.email, '');
    send(res, 200, { ok: true });
  });
  route('PUT', /^\/team\/([^/]{3,254})$/, 'team.manage', async (req, res, u, b, m) => {
    const email = lower(decodeURIComponent(m[1])), t = await store.get('user', email); if (!t) return fail(res, 404, 'No such person.');
    const owner = lower(process.env.ADMIN_EMAIL || require('./seed.js').DEFAULT_ADMIN);
    if (email === owner) return fail(res, 400, 'The site owner always stays an active admin.');
    if (b.role && AUTH.ROLES.includes(b.role)) t.role = b.role;
    if (b.status === 'disabled' || (b.status === 'active' && t.pass)) t.status = b.status;
    await store.put('user', email, t);
    if (t.status === 'disabled') for (const r of await store.list('session')) if (r.data.email === email) await store.del('session', r.id);
    await audit(u.email, 'changed a team member', email, `${t.role}, ${t.status}`);
    send(res, 200, { ok: true, user: publicUser(t) });
  });
  route('DELETE', /^\/team\/([^/]{3,254})$/, 'team.manage', async (req, res, u, b, m) => {
    const email = lower(decodeURIComponent(m[1])), owner = lower(process.env.ADMIN_EMAIL || require('./seed.js').DEFAULT_ADMIN);
    if (email === owner || email === u.email) return fail(res, 400, 'You cannot remove yourself or the site owner.');
    if (!await store.get('user', email)) return fail(res, 404, 'No such person.');
    await store.del('user', email);
    for (const r of await store.list('session')) if (r.data.email === email) await store.del('session', r.id);
    for (const r of await store.list('invite')) if (r.data.email === email) await store.del('invite', r.id);
    await audit(u.email, 'removed from the team', email, '');
    send(res, 200, { ok: true });
  });
  // everyone signs out everywhere (a stolen laptop, a leaked password)
  route('POST', /^\/team\/sign-out-all$/, 'team.manage', async (req, res, u) => {
    for (const r of await store.list('session')) if (r.id !== u.sid) await store.del('session', r.id);
    await audit(u.email, 'signed everyone else out', '', '');
    send(res, 200, { ok: true });
  });
  route('GET', /^\/activity$/, 'team.manage', async (req, res) => send(res, 200, { ok: true, items: (await store.list('audit')).slice(-200).reverse().map(r => r.data) }));
  // ---------- my account ----------
  route('PUT', /^\/me$/, 'any', async (req, res, u, b) => {
    const t = await store.get('user', u.email);
    if (b.name !== undefined) t.name = clip(String(b.name).trim(), 80);
    if (b.newPassword) {
      if (!await AUTH.checkPassword(String(b.password || ''), t.pass)) return fail(res, 400, 'Your current password is not right.');
      const bad = AUTH.passwordProblem(b.newPassword); if (bad) return fail(res, 400, bad);
      t.pass = await AUTH.hashPassword(b.newPassword);
      for (const r of await store.list('session')) if (r.data.email === u.email && r.id !== u.sid) await store.del('session', r.id);
      await audit(u.email, 'changed their password', '', '');
    }
    await store.put('user', u.email, t);
    send(res, 200, { ok: true, user: publicUser(t) });
  });

  // ---------- the dispatcher ----------
  async function handle(req, res, url) {
    const p = url.pathname.slice('/admin/api'.length) || '/';
    try {
      // changes must come from the admin page itself
      if (req.method !== 'GET') {
        if (req.headers['x-pf-admin'] !== '1') return fail(res, 403, 'Missing the admin header.');
        const o = req.headers.origin; if (o && o !== origin(req) && o !== 'null') return fail(res, 403, 'Wrong origin.');
      }
      const r = R.find(x => x.method === req.method && x.re.test(p));
      if (!r) return fail(res, 404, 'Not found.');
      const m = p.match(r.re);
      const u = await sessionUser(req);
      if (r.need && !u) return fail(res, 401, 'Please sign in again.');
      if (r.need && r.need !== 'any' && !AUTH.can(u.role, r.need)) return fail(res, 403, 'Your role cannot do this. Ask an admin.');
      let b = {};
      if (req.method !== 'GET') { try { b = await readBody(req); } catch (e) { return fail(res, e.message === 'too big' ? 413 : 400, e.message === 'too big' ? 'That is too much text at once.' : 'Bad request.'); } }
      await r.fn(req, res, u, b, m, url);
    } catch (e) {
      log('admin api error: ' + (e.stack || e.message));
      if (!res.headersSent) fail(res, 500, 'Something went wrong on the server. Try again.');
    }
  }
  return { handle, sessionUser, publishProblems, summary };
}
module.exports = { createAdmin, BATCHES };
