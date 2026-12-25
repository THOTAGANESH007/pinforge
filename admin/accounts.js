'use strict';
/* Student accounts, under /api/account/. One account per email: the email is the account's id, written the way Gmail reads it
   (lower case; for gmail.com no dots and no "+tag"), so "A.Kash+x@Gmail.com" and "akash@gmail.com" are the same account.
   Two ways in, both landing on that one account:
     - email and password: a new account exists only after the 6-digit code mailed to that address is typed in (nobody can
       take someone else's email); "forgot password" mails a code too;
     - Google: Google has already checked the email (email_verified).
   Progress (lessons done, practice, solved labs, saved code) is one JSON document per account with a revision number, so two
   devices never silently undo each other: a save based on an older revision is merged instead of replacing.
   Store documents: student (id = account key), ssession (id = token hash), scode (id = purpose:key), progress (id = key).
   A student's own simulator projects (25 Dec 2026): sproj (id = key/projectId: name, board, code, circuit) with one index per
   student, sprojs (id = key: the list without code). Sharing one on the Community page copies it to shared (id = share id),
   listed newest first in sharedidx (id = 'all'); the team can hide a shared project from the admin (hidden = true).
   Settings (environment): GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET switch Google on; BREVO_API_KEY + MAIL_FROM (+ MAIL_NAME)
   switch the codes by email on (Brevo's HTTPS API: Render's free plan blocks the SMTP ports); PF_MAIL_LOG=1 prints the codes
   in the server log instead (only for a computer of your own). */
const crypto = require('crypto');
const AUTH = require('./auth.js');

const COOKIE = 'pf_s', DAYS30 = 30 * 24 * 3600 * 1000, CODE_MIN = 15;
const LIMITS = { codeChars: 20000, codeFiles: 200, logLen: 500, body: 700 * 1024, projects: 100, projCode: 60000, projCircuit: 200 * 1024, shared: 3000 };

// ---------- the account key: one per real mailbox ----------
function accountKey(email) {
  const e = String(email || '').trim().toLowerCase(), at = e.lastIndexOf('@');
  if (at < 1) return '';
  let user = e.slice(0, at), dom = e.slice(at + 1);
  if (dom === 'googlemail.com') dom = 'gmail.com';
  if (dom === 'gmail.com') user = user.split('+')[0].replace(/\./g, '');
  return user + '@' + dom;
}
const isEmail = s => typeof s === 'string' && s.length <= 254 && /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(s.trim());

// ---------- merging two copies of a student's progress ----------
const obj = x => (x && typeof x === 'object' && !Array.isArray(x)) ? x : {};
const arr = x => Array.isArray(x) ? x : [];
const str = (s, n) => String(s == null ? '' : s).slice(0, n);
function cleanDoc(d) {   // keep only what the website writes, with sizes capped
  d = obj(d);
  const out = { lessons: {}, last: {}, solved: [], practice: {}, code: {} };
  for (const [c, a] of Object.entries(obj(d.lessons)).slice(0, 50)) out.lessons[str(c, 60)] = [...new Set(arr(a).map(x => str(x, 12)))].slice(0, 400);
  out.last = JSON.parse(JSON.stringify(obj(d.last)).slice(0, 2000) || '{}');
  out.solved = [...new Set(arr(d.solved).map(x => str(x, 80)))].slice(0, 2000);
  const p = obj(d.practice);
  out.practice = { solved: obj(p.solved), days: obj(p.days), tries: obj(p.tries), log: arr(p.log).slice(0, LIMITS.logLen), potd: obj(p.potd) };
  let files = 0;
  for (const [k, v] of Object.entries(obj(d.code))) { if (files++ >= LIMITS.codeFiles) break; if (typeof v === 'string') out.code[str(k, 80)] = v.slice(0, LIMITS.codeChars); }
  return out;
}
function mergeDocs(a, b) {   // everything from both; b (the newer side) wins where the two disagree
  a = cleanDoc(a); b = cleanDoc(b);
  const m = cleanDoc(b);
  for (const [c, l] of Object.entries(a.lessons)) m.lessons[c] = [...new Set([...(m.lessons[c] || []), ...l])];
  if (!Object.keys(m.last).length) m.last = a.last;
  m.solved = [...new Set([...a.solved, ...b.solved])];
  const pa = a.practice, pb = b.practice, ps = m.practice;
  for (const [id, s] of Object.entries(pa.solved)) {   // a problem solved on both sides: the earlier solve counts, boards add up
    const t = ps.solved[id];
    if (!t) { ps.solved[id] = s; continue; }
    const early = String(obj(s).at || '9') < String(obj(t).at || '9') ? s : t;
    ps.solved[id] = Object.assign({}, early, { boards: Object.assign({}, obj(s).boards, obj(t).boards) });
  }
  for (const [day, n] of Object.entries(pa.days)) ps.days[day] = Math.max(+ps.days[day] || 0, +n || 0);
  for (const [id, n] of Object.entries(pa.tries)) ps.tries[id] = Math.max(+ps.tries[id] || 0, +n || 0);
  const seen = new Set(), log = [];   // newest first, as the simulator writes it
  for (const e of [...pb.log, ...pa.log]) { const k = JSON.stringify(e); if (!seen.has(k)) { seen.add(k); log.push(e); } }
  ps.log = log.sort((x, y) => (+obj(y).t || 0) - (+obj(x).t || 0)).slice(0, LIMITS.logLen);
  Object.assign(ps.potd, pa.potd, pb.potd);
  for (const [k, v] of Object.entries(a.code)) if (!(k in m.code)) m.code[k] = v;
  return cleanDoc(m);
}

// ---------- a student's own project: what the simulator sends, checked and capped ----------
const CONTACT_EMAIL = 'akashreddy7778@gmail.com';   // contact messages are mailed here; set CONTACT_EMAIL on Render to change it
const BOARDS = ['bluepill', 'lpc1768', 'nucleo'];
const projId = s => typeof s === 'string' && /^[a-z0-9]{6,16}$/.test(s);
function cleanProject(b) {
  b = obj(b);
  const c = obj(b.circuit), parts = arr(c.parts).slice(0, 300).filter(x => x && typeof x === 'object'), wires = arr(c.wires).slice(0, 2000).filter(Array.isArray);
  const circuit = { parts, wires };
  if (JSON.stringify(circuit).length > LIMITS.projCircuit) throw new Error('too big');
  if (typeof b.code === 'string' && b.code.length > LIMITS.projCode) throw new Error('too big');
  return { name: str(b.name, 60).trim() || 'My project', board: BOARDS.includes(b.board) ? b.board : 'bluepill', code: typeof b.code === 'string' ? b.code : '',
    circuit, baud: Math.max(0, Math.min(4000000, +b.baud || 0)) || undefined };
}
const shortName = n => { const w = String(n || '').trim().split(/\s+/).filter(Boolean); return w.length ? (w[0] + (w[1] ? ' ' + w[w.length - 1][0].toUpperCase() + '.' : '')).slice(0, 40) : 'A student'; };

// ---------- email (Brevo's HTTPS API), or the server log on a computer of your own ----------
function makeMailer(env, log) {
  const outbox = [];   // the last mails, for tests
  if (env.BREVO_API_KEY && env.MAIL_FROM) {
    return { on: true, outbox, async send(to, subject, text) {
      const r = await fetch(env.BREVO_URL || 'https://api.brevo.com/v3/smtp/email', { method: 'POST',
        headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { email: env.MAIL_FROM, name: env.MAIL_NAME || 'PinForge' }, to: [{ email: to }], subject, textContent: text }) });
      if (!r.ok) { log('mail to ' + to + ' failed: ' + r.status + ' ' + (await r.text()).slice(0, 200)); throw new Error('mail failed'); }
    } };
  }
  if (env.PF_MAIL_LOG === '1') return { on: true, outbox, async send(to, subject, text) { outbox.push({ to, subject, text }); if (outbox.length > 50) outbox.shift(); log('mail to ' + to + ': ' + subject); } };
  return { on: false, outbox, async send() { throw new Error('mail is not set up'); } };
}

function createAccounts({ store, env = process.env, log = console.log }) {
  const mail = makeMailer(env, log);
  const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET,
    auth: env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth', token: env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token' } : null;
  const canSignIn = !!google || mail.on;   // with no way to create an account, nothing is locked: the site works as before
  const signins = new AUTH.Limiter(8, 15 * 60 * 1000), mails = new AUTH.Limiter(5, 60 * 60 * 1000), mailsIp = new AUTH.Limiter(20, 60 * 60 * 1000);
  const now = () => new Date().toISOString();

  // ---------- plumbing ----------
  const send = (res, code, o, extra) => { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, extra || {})); res.end(JSON.stringify(o)); };
  const fail = (res, code, msg, more) => send(res, code, Object.assign({ ok: false, error: msg }, more || {}));
  const readBody = req => new Promise((resolve, reject) => {
    let b = '', big = false;
    req.on('data', c => { b += c; if (b.length > LIMITS.body) { big = true; req.destroy(); } });
    req.on('end', () => { if (big) return reject(new Error('too big')); try { resolve(b ? JSON.parse(b) : {}); } catch (e) { reject(new Error('bad json')); } });
    req.on('error', reject); req.on('close', () => big && reject(new Error('too big')));
  });
  const cookies = req => Object.fromEntries(String(req.headers.cookie || '').split(';').map(x => x.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
  const https = req => req.headers['x-forwarded-proto'] === 'https' || !!(req.socket && req.socket.encrypted);
  const cookie = (req, name, val, ms, pathOnly) => `${name}=${val}; Path=${pathOnly || '/'}; HttpOnly; SameSite=Lax${https(req) ? '; Secure' : ''}; Max-Age=${Math.floor(ms / 1000)}`;
  const ipOf = req => String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();
  const origin = req => env.PF_PUBLIC_URL ? env.PF_PUBLIC_URL.replace(/\/$/, '') : `${https(req) ? 'https' : 'http'}://${req.headers.host}`;
  const safeNext = n => (typeof n === 'string' && /^\/(?![\/\\])[^\s]*$/.test(n) && n.length < 500) ? n : '/';
  const publicUser = u => ({ key: u.key, email: u.email, name: u.name || '', google: !!u.google, password: !!u.pass, created: u.created });

  async function user(req) {
    const t = cookies(req)[COOKIE]; if (!t || t.length > 100) return null;
    const sid = AUTH.tokenId(t), s = await store.get('ssession', sid);
    if (!s || s.expires < Date.now()) { if (s) await store.del('ssession', sid); return null; }
    const u = await store.get('student', s.key);
    if (!u || u.status === 'disabled') return null;
    if (!u.lastActive || Date.now() - Date.parse(u.lastActive) > 10 * 60 * 1000) { u.lastActive = now(); await store.put('student', u.key, u); }
    return Object.assign(u, { sid });
  }
  async function startSession(req, u) {
    const t = AUTH.newToken();
    await store.put('ssession', AUTH.tokenId(t), { key: u.key, created: now(), expires: Date.now() + DAYS30, ua: String(req.headers['user-agent'] || '').slice(0, 200) });
    return cookie(req, COOKIE, t, DAYS30);
  }

  // ---------- 6-digit codes ----------
  const hashCode = (key, code) => crypto.createHash('sha256').update(key + ':' + code).digest('hex');
  async function mailCode(req, purpose, key, email, extra) {
    if (mails.blocked(key) || mailsIp.blocked(ipOf(req))) return 'Too many codes were sent. Wait an hour and try again.';
    mails.hit(key); mailsIp.hit(ipOf(req));
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    await store.put('scode', purpose + ':' + key, Object.assign({ hash: hashCode(key, code), expires: Date.now() + CODE_MIN * 60000, tries: 0 }, extra || {}));
    const what = purpose === 'signup' ? 'to finish creating your PinForge account' : 'to choose a new PinForge password';
    try { await mail.send(email, `Your PinForge code: ${code}`, `Hello,\n\nType this code ${what}:\n\n${code}\n\nIt works for ${CODE_MIN} minutes. If you did not ask for it, you can ignore this email.\n\nPinForge`); }
    catch (e) { return 'We could not send the email. Try again in a few minutes.'; }
    return null;
  }
  async function checkCode(purpose, key, code) {
    const id = purpose + ':' + key, c = await store.get('scode', id);
    if (!c || c.expires < Date.now()) return { err: 'That code has expired. Ask for a new one.' };
    if (c.tries >= 5) { await store.del('scode', id); return { err: 'Too many wrong tries. Ask for a new code.' }; }
    if (!/^\d{6}$/.test(String(code || '')) || hashCode(key, String(code)) !== c.hash) { c.tries++; await store.put('scode', id, c); return { err: 'That code is not right. Check the email and try again.' }; }
    await store.del('scode', id);
    return { c };
  }

  // ---------- routes ----------
  async function handle(req, res, url) {
    const p = url.pathname.slice('/api/account'.length) || '/';
    try {
      if (req.method === 'POST' && req.headers['x-pf'] !== '1') return fail(res, 403, 'Refused.');   // a page on another site cannot set this header
      if (req.method === 'GET' && p === '/me') {
        const u = await user(req);
        return send(res, 200, { ok: true, user: u ? publicUser(u) : null, google: !!google, email: mail.on, on: canSignIn });
      }
      if (req.method === 'POST' && p === '/signup') {
        const b = await readBody(req), email = String(b.email || '').trim(), key = accountKey(email), name = String(b.name || '').trim().slice(0, 80);
        if (!mail.on) return fail(res, 503, 'Signing up with email is not switched on yet. Use "Continue with Google".');
        if (!name) return fail(res, 400, 'Type your name.');
        if (!isEmail(email) || !key) return fail(res, 400, 'Type a valid email address.');
        const pw = AUTH.passwordProblem(b.password); if (pw) return fail(res, 400, pw);
        const old = await store.get('student', key);
        if (old) return fail(res, 409, old.pass ? 'An account with this email already exists. Sign in instead.' : 'This email already has an account, made with Google. Use "Continue with Google", or "Forgot password" to add a password.', { exists: true });
        const err = await mailCode(req, 'signup', key, email, { email, name, pass: await AUTH.hashPassword(b.password) });
        if (err) return fail(res, 429, err);
        return send(res, 200, { ok: true, next: 'code' });
      }
      if (req.method === 'POST' && p === '/verify') {
        const b = await readBody(req), key = accountKey(b.email);
        const { c, err } = await checkCode('signup', key, b.code); if (err) return fail(res, 400, err);
        let u = await store.get('student', key);
        if (u) return fail(res, 409, 'An account with this email already exists. Sign in instead.', { exists: true });
        u = { key, email: c.email, name: c.name, pass: c.pass, google: null, verified: true, status: 'active', created: now() };
        await store.put('student', key, u);
        log('new student account ' + key);
        return send(res, 200, { ok: true, user: publicUser(u) }, { 'Set-Cookie': await startSession(req, u) });
      }
      if (req.method === 'POST' && p === '/signin') {
        const b = await readBody(req), key = accountKey(b.email), ip = ipOf(req);
        if (signins.blocked(key) || signins.blocked(ip)) return fail(res, 429, 'Too many tries. Wait 15 minutes and try again.');
        const u = key ? await store.get('student', key) : null;
        if (!u || !u.pass || u.status === 'disabled' || !(await AUTH.checkPassword(b.password, u.pass))) {
          signins.hit(key); signins.hit(ip);
          if (u && !u.pass) return fail(res, 401, 'This account was made with Google. Use "Continue with Google", or "Forgot password" to add a password.');
          return fail(res, 401, 'The email or the password is not right.');
        }
        signins.clear(key);
        return send(res, 200, { ok: true, user: publicUser(u) }, { 'Set-Cookie': await startSession(req, u) });
      }
      if (req.method === 'POST' && p === '/signout') {
        const u = await user(req); if (u) await store.del('ssession', u.sid);
        return send(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, COOKIE, '', 0) });
      }
      if (req.method === 'POST' && p === '/reset/start') {
        const b = await readBody(req), email = String(b.email || '').trim(), key = accountKey(email);
        if (!mail.on) return fail(res, 503, 'Email codes are not switched on yet.');
        if (!isEmail(email) || !key) return fail(res, 400, 'Type a valid email address.');
        const u = await store.get('student', key);
        if (u && u.status !== 'disabled') { const err = await mailCode(req, 'reset', key, u.email); if (err) return fail(res, 429, err); }
        return send(res, 200, { ok: true, next: 'code' });   // the same answer either way: nobody learns which emails have accounts
      }
      if (req.method === 'POST' && p === '/reset/finish') {
        const b = await readBody(req), key = accountKey(b.email);
        const pw = AUTH.passwordProblem(b.password); if (pw) return fail(res, 400, pw);
        const { err } = await checkCode('reset', key, b.code); if (err) return fail(res, 400, err);
        const u = await store.get('student', key); if (!u || u.status === 'disabled') return fail(res, 400, 'That code is not right.');
        u.pass = await AUTH.hashPassword(b.password); u.verified = true;
        await store.put('student', key, u);
        for (const r of await store.list('ssession')) if (r.data.key === key) await store.del('ssession', r.id);   // a new password signs out everywhere
        return send(res, 200, { ok: true, user: publicUser(u) }, { 'Set-Cookie': await startSession(req, u) });
      }
      // ---------- Google ----------
      if (req.method === 'GET' && p === '/google/start') {
        if (!google) { res.writeHead(302, { Location: '/signin/?error=google' }); return res.end(); }
        const state = AUTH.newToken(), next = safeNext(url.searchParams.get('next'));
        const q = new URLSearchParams({ client_id: google.id, redirect_uri: origin(req) + '/api/account/google/callback', response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
        res.writeHead(302, { Location: google.auth + '?' + q, 'Set-Cookie': cookie(req, 'pf_g', encodeURIComponent(state + ' ' + next), 10 * 60000, '/api/account/google') });
        return res.end();
      }
      if (req.method === 'GET' && p === '/google/callback') {
        const back = (where, c) => { res.writeHead(302, Object.assign({ Location: where }, c ? { 'Set-Cookie': c } : {})); res.end(); };
        const [state, next] = String(cookies(req).pf_g || '').split(' ');
        if (!google || !state || url.searchParams.get('state') !== state || !url.searchParams.get('code')) return back('/signin/?error=google');
        const r = await fetch(google.token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ code: url.searchParams.get('code'), client_id: google.id, client_secret: google.secret, redirect_uri: origin(req) + '/api/account/google/callback', grant_type: 'authorization_code' }) });
        const j = r.ok ? await r.json() : null;
        // the ID token came straight from Google's token endpoint over HTTPS, so its signature need not be checked (OpenID Connect Core 3.1.3.7)
        let claims = null; try { claims = JSON.parse(Buffer.from(String(j.id_token).split('.')[1], 'base64url').toString()); } catch (e) {}
        if (!claims || claims.aud !== google.id || !/^(https:\/\/)?accounts\.google\.com$/.test(claims.iss) || claims.exp * 1000 < Date.now() || !claims.email || claims.email_verified !== true) return back('/signin/?error=google');
        const key = accountKey(claims.email);
        let u = await store.get('student', key);
        if (u && u.status === 'disabled') return back('/signin/?error=disabled');
        if (!u) { u = { key, email: claims.email, name: String(claims.name || claims.email.split('@')[0]).slice(0, 80), pass: null, google: claims.sub, verified: true, status: 'active', created: now() }; log('new student account ' + key + ' (Google)'); }
        else if (!u.google) u.google = claims.sub;
        await store.put('student', key, u);
        return back(safeNext(next ? decodeURIComponent(next) : '/'), await startSession(req, u));
      }
      // ---------- progress ----------
      if (p === '/progress' && (req.method === 'GET' || req.method === 'PUT')) {
        const u = await user(req); if (!u) return fail(res, 401, 'Sign in first.', { signin: true });
        const cur = (await store.get('progress', u.key)) || { rev: 0, doc: cleanDoc({}) };
        if (req.method === 'GET') return send(res, 200, { ok: true, rev: cur.rev, doc: cur.doc });
        if (req.headers['x-pf'] !== '1') return fail(res, 403, 'Refused.');
        const b = await readBody(req);
        const doc = (+b.base === cur.rev) ? cleanDoc(b.doc) : mergeDocs(cur.doc, b.doc);   // based on an older copy: merge, never undo
        const next = { rev: cur.rev + 1, doc, updated: now() };
        await store.put('progress', u.key, next);
        return send(res, 200, { ok: true, rev: next.rev, doc, merged: +b.base !== cur.rev });
      }
      // ---------- the student's own projects ----------
      let m;
      if ((m = p.match(/^\/projects(?:\/([a-z0-9]{6,16}))?(\/share)?$/))) {
        const u = await user(req); if (!u) return fail(res, 401, 'Sign in first.', { signin: true });
        if (req.method !== 'GET' && req.headers['x-pf'] !== '1') return fail(res, 403, 'Refused.');
        const idx = (await store.get('sprojs', u.key)) || { list: [] }, pid = m[1], share = !!m[2];
        const saveIdx = () => store.put('sprojs', u.key, idx);
        if (!pid) {
          if (req.method !== 'GET') return fail(res, 404, 'Not found.');
          return send(res, 200, { ok: true, projects: idx.list.slice().sort((a, b) => a.updated < b.updated ? 1 : -1) });
        }
        const at = idx.list.findIndex(x => x.id === pid), cur = await store.get('sproj', u.key + '/' + pid);
        if (!share && req.method === 'GET') return cur ? send(res, 200, { ok: true, project: Object.assign({ id: pid }, cur) }) : fail(res, 404, 'No such project.');
        if (!share && req.method === 'PUT') {
          if (!cur && idx.list.length >= LIMITS.projects) return fail(res, 409, 'You have ' + LIMITS.projects + ' projects. Delete one to save a new one.');
          const pr = cleanProject(await readBody(req)), t = now();
          const doc = Object.assign({}, pr, { created: (cur && cur.created) || t, updated: t, shared: (cur && cur.shared) || null });
          await store.put('sproj', u.key + '/' + pid, doc);
          const sum = { id: pid, name: doc.name, board: doc.board, parts: doc.circuit.parts.length, created: doc.created, updated: t, shared: doc.shared };
          if (at >= 0) idx.list[at] = sum; else idx.list.push(sum);
          await saveIdx();
          return send(res, 200, { ok: true, project: sum });
        }
        if (!share && req.method === 'DELETE') {
          if (cur && cur.shared) await unshare(cur.shared);
          await store.del('sproj', u.key + '/' + pid);
          if (at >= 0) { idx.list.splice(at, 1); await saveIdx(); }
          return send(res, 200, { ok: true });
        }
        if (share && (req.method === 'POST' || req.method === 'DELETE')) {
          if (!cur) return fail(res, 404, 'Save the project first.');
          if (req.method === 'DELETE') {
            if (cur.shared) await unshare(cur.shared);
            cur.shared = null; await store.put('sproj', u.key + '/' + pid, cur);
            if (at >= 0) { idx.list[at].shared = null; await saveIdx(); }
            return send(res, 200, { ok: true, shared: null });
          }
          const b = obj(await readBody(req)), title = str(b.title, 80).trim() || cur.name, about = str(b.about, 400).trim();
          if (!cur.code.trim() && !cur.circuit.parts.length) return fail(res, 400, 'This project is empty: add code or parts first.');
          const sid = cur.shared || crypto.randomBytes(6).toString('hex'), old = await store.get('shared', sid), t = now();
          const sh = { title, about, board: cur.board, code: cur.code, circuit: cur.circuit, baud: cur.baud, author: shortName(u.name), owner: u.key, pid,
            created: (old && old.created) || t, updated: t, remixes: (old && old.remixes) || 0, hidden: !!(old && old.hidden) };
          await store.put('shared', sid, sh);
          await indexShared(sid, sh);
          cur.shared = sid; await store.put('sproj', u.key + '/' + pid, cur);
          if (at >= 0) { idx.list[at].shared = sid; await saveIdx(); }
          return send(res, 200, { ok: true, shared: sid });
        }
        return fail(res, 404, 'Not found.');
      }
      return fail(res, 404, 'Not found.');
    } catch (e) {
      if (e.message === 'too big') return fail(res, 413, 'That is too much to save at once.');
      if (e.message === 'bad json') return fail(res, 400, 'Bad request.');
      log('account error: ' + (e.stack || e.message));
      return fail(res, 500, 'Something went wrong. Try again.');
    }
  }
  // ---------- Community: projects students shared (public, read-only) ----------
  const sumOf = (sid, sh) => ({ id: sid, title: sh.title, about: sh.about, board: sh.board, author: sh.author, parts: [...new Set(arr(obj(sh.circuit).parts).map(x => x.type))].slice(0, 12),
    created: sh.created, updated: sh.updated, remixes: sh.remixes || 0, hidden: !!sh.hidden });
  async function indexShared(sid, sh) {
    const ix = (await store.get('sharedidx', 'all')) || { list: [] };
    ix.list = ix.list.filter(x => x.id !== sid);
    if (sh) ix.list.unshift(sumOf(sid, sh));
    ix.list = ix.list.slice(0, LIMITS.shared);
    await store.put('sharedidx', 'all', ix);
  }
  async function unshare(sid) { await store.del('shared', sid); await indexShared(sid, null); }
  const remixed = new AUTH.Limiter(30, 60 * 60 * 1000);
  async function community(req, res, url) {
    const p = url.pathname.slice('/api/community'.length) || '/';
    try {
      if (req.method === 'GET' && (p === '/' || p === '')) {
        const ix = (await store.get('sharedidx', 'all')) || { list: [] };
        let list = ix.list.filter(x => !x.hidden);
        if (url.searchParams.get('sort') === 'remix') list = list.slice().sort((a, b) => (b.remixes || 0) - (a.remixes || 0) || (a.created < b.created ? 1 : -1));
        return send(res, 200, { ok: true, projects: list.slice(0, 300).map(x => { const y = Object.assign({}, x); delete y.hidden; return y; }) });
      }
      let m;
      if ((m = p.match(/^\/([a-f0-9]{12})$/)) && req.method === 'GET') {
        const sh = await store.get('shared', m[1]); if (!sh || sh.hidden) return fail(res, 404, 'This project is not shared any more.');
        return send(res, 200, { ok: true, project: { id: m[1], title: sh.title, about: sh.about, board: sh.board, author: sh.author, code: sh.code, circuit: sh.circuit, baud: sh.baud, created: sh.created, updated: sh.updated, remixes: sh.remixes || 0 } });
      }
      if ((m = p.match(/^\/([a-f0-9]{12})\/remix$/)) && req.method === 'POST') {
        if (req.headers['x-pf'] !== '1') return fail(res, 403, 'Refused.');
        const sh = await store.get('shared', m[1]); if (!sh || sh.hidden) return fail(res, 404, 'Not found.');
        const u = await user(req);
        if (remixed.blocked(ipOf(req)) || (u && u.key === sh.owner)) return send(res, 200, { ok: true, remixes: sh.remixes || 0 });
        remixed.hit(ipOf(req));
        sh.remixes = (sh.remixes || 0) + 1; await store.put('shared', m[1], sh);
        const ix = (await store.get('sharedidx', 'all')) || { list: [] }, e = ix.list.find(x => x.id === m[1]); if (e) { e.remixes = sh.remixes; await store.put('sharedidx', 'all', ix); }
        return send(res, 200, { ok: true, remixes: sh.remixes });
      }
      return fail(res, 404, 'Not found.');
    } catch (e) {
      log('community error: ' + (e.stack || e.message));
      return fail(res, 500, 'Something went wrong. Try again.');
    }
  }
  // the team's view (admin/api.js): every shared project, hidden ones too, and hiding one
  async function sharedList() { return ((await store.get('sharedidx', 'all')) || { list: [] }).list; }
  async function sharedHide(sid, hidden) {
    const sh = await store.get('shared', sid); if (!sh) return null;
    sh.hidden = !!hidden; await store.put('shared', sid, sh); await indexShared(sid, sh);
    return sumOf(sid, sh);
  }
  // ---------- the Contact page (/contact/): a message to the team, kept as store kind 'msg' and listed in the admin's Messages page ----------
  const ROLES_C = ['student', 'teacher', 'college', 'other'], TOPICS = ['classroom', 'question', 'problem', 'other'];
  const contacts = new AUTH.Limiter(5, 60 * 60 * 1000);
  async function contact(req, res) {
    if (req.method !== 'POST') return fail(res, 405, 'Use POST.');
    if (req.headers['x-pf'] !== '1') return fail(res, 403, 'Refused.');
    let b; try { b = obj(await readBody(req)); } catch (e) { return fail(res, 400, 'Your message could not be read.'); }
    if (b.website) return send(res, 200, { ok: true });   // a robot filled the hidden field: pretend it worked, keep nothing
    const name = str(b.name, 80).trim(), email = str(b.email, 120).trim().toLowerCase(), message = str(b.message, 3000).trim();
    if (!name) return fail(res, 400, 'Write your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, 'Write an email address we can answer.');
    if (message.length < 10) return fail(res, 400, 'Write a little more in the message.');
    if (contacts.blocked(ipOf(req))) return fail(res, 429, 'Too many messages from here. Try again in an hour.');
    contacts.hit(ipOf(req));
    const u = await user(req).catch(() => null);
    const id = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
    const m = { name, email, role: ROLES_C.includes(b.role) ? b.role : 'other', topic: TOPICS.includes(b.topic) ? b.topic : 'other',
      org: str(b.org, 120).trim(), size: str(b.size, 20).trim(), message, created: now(), done: false, account: u ? u.key : '' };
    await store.put('msg', id, m);
    const to = env.CONTACT_EMAIL || CONTACT_EMAIL;   // the address the website gives for questions (the user, 25 Dec 2026)
    if (mail.on && to) mail.send(to, 'PinForge: a message from ' + name + (m.topic === 'classroom' ? ' (classroom)' : ''),
      `${name} <${email}>, ${m.role}${m.org ? ', ' + m.org : ''}${m.size ? ', ' + m.size + ' students' : ''}\n\n${message}\n\nAnswer by email. The message is also in the admin, under Messages.`).catch(e => log('contact mail failed: ' + e.message));
    return send(res, 200, { ok: true });
  }
  return { handle, community, contact, sharedList, sharedHide, user, mail, google, canSignIn, accountKey };
}

module.exports = { createAccounts, accountKey, mergeDocs, cleanDoc };
