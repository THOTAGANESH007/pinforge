// Student accounts (admin/accounts.js) through a real server.js: one account per email, the email code, sign in and out,
// forgotten password, Google (against a stand-in for Google's token endpoint), building code only when signed in, and the
// saved progress with its revision numbers (two devices merge instead of undoing each other).
// Run: node tests/t_accounts.js
const cp = require('child_process'), http = require('http'), path = require('path'), fs = require('fs'), os = require('os');
const root = path.join(__dirname, '..'), PORT = 3000 + Math.floor(Math.random() * 900) + 7000, GPORT = PORT + 1;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, failc = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('PASS ' + name); } else { failc++; console.log('FAIL ' + name + (info !== undefined ? '  ' + String(typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 300) : '')); } };
const A = require('../admin/accounts.js');

function req(method, p, body, jar, headers) {
  return new Promise((res, rej) => {
    const b = body === undefined ? null : JSON.stringify(body);
    const h = Object.assign({ 'X-PF': '1' }, b ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } : {}, jar && jar.c ? { Cookie: jar.c } : {}, headers || {});
    const r = http.request({ port: PORT, path: p, method, headers: h }, x => {
      let d = ''; x.on('data', c => d += c);
      x.on('end', () => {
        const sc = x.headers['set-cookie'];
        if (jar && sc) for (const c of sc) { const [kv] = c.split(';'); const [k, v] = kv.split('='); const m = new Map((jar.c || '').split('; ').filter(Boolean).map(s => s.split('='))); if (v) m.set(k, v); else m.delete(k); jar.c = [...m].map(e => e.join('=')).join('; '); }
        let j = null; try { j = JSON.parse(d); } catch (e) {}
        res({ s: x.statusCode, j, d, h: x.headers });
      });
    });
    r.on('error', rej); if (b) r.write(b); r.end();
  });
}

(async () => {
  // pure functions first
  ok('key: Gmail ignores dots, +tags and capitals', A.accountKey('A.Kash+x@Gmail.com') === 'akash@gmail.com' && A.accountKey('akash@googlemail.com') === 'akash@gmail.com');
  ok('key: other mail services keep dots', A.accountKey('John.Doe@Yahoo.com') === 'john.doe@yahoo.com');
  const m = A.mergeDocs({ lessons: { lpc1768: ['1.1'] }, solved: ['a'], practice: { solved: { p: { at: '2026-12-01', boards: { lpc1768: 1 } } }, days: { '2026-12-01': 1 } } },
    { lessons: { lpc1768: ['1.2'] }, solved: ['b'], practice: { solved: { p: { at: '2026-12-05', boards: { bluepill: 1 } } }, days: { '2026-12-01': 2 } } });
  ok('merge: lessons, solved labs and practice add up; the earlier solve counts; boards add up', m.lessons.lpc1768.length === 2 && m.solved.length === 2 && m.practice.solved.p.at === '2026-12-01' && m.practice.solved.p.boards.bluepill === 1 && m.practice.days['2026-12-01'] === 2, m);

  // a stand-in for Google's token endpoint: it hands out an ID token for the email in the code
  const gsrv = http.createServer((q, s) => {
    let b = ''; q.on('data', c => b += c); q.on('end', () => {
      const f = new URLSearchParams(b), code = f.get('code') || '';
      const [email, verified, aud] = code.split('|');
      const part = o => Buffer.from(JSON.stringify(o)).toString('base64url');
      const tok = part({ alg: 'RS256' }) + '.' + part({ iss: 'https://accounts.google.com', aud: aud || 'cid', sub: 'g-' + email, email, email_verified: verified !== 'no', name: 'G User', exp: Math.floor(Date.now() / 1000) + 600 }) + '.sig';
      s.writeHead(f.get('client_secret') === 'secret' ? 200 : 401, { 'content-type': 'application/json' }); s.end(JSON.stringify({ id_token: tok }));
    });
  }).listen(GPORT);

  const dataFile = path.join(os.tmpdir(), 'pf-acc-' + PORT + '.json');
  const env = Object.assign({}, process.env, { PORT: String(PORT), PF_DATA_FILE: dataFile, PF_MAIL_LOG: '1', ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: '', PF_CONTENT_SKIP: '*',
    GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_AUTH_URL: 'http://localhost:' + GPORT + '/auth', GOOGLE_TOKEN_URL: 'http://localhost:' + GPORT + '/token' });
  delete env.DATABASE_URL; delete env.PF_OPEN_COMPILE; delete env.BREVO_API_KEY;
  let log = '';
  const srv = cp.spawn('node', ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', c => log += c); srv.stderr.on('data', c => log += c);
  const lastCode = to => { const all = [...log.matchAll(/mail to (\S+): Your PinForge code: (\d{6})/g)].filter(x => x[1] === to); return all.length ? all[all.length - 1][2] : null; };
  try {
    for (let i = 0; i < 200 && !/\[accounts\] Google/.test(log) && !/could not start/.test(log); i++) await sleep(100);
    ok('the server starts with accounts on: Google on, email codes on, building for signed-in students', /Google sign-in on, email codes on, building code for signed-in students/.test(log), log.slice(-500));

    const guest = {}, me = await req('GET', '/api/account/me', undefined, guest);
    ok('me: a guest is nobody, and Google and email are offered', me.j && me.j.ok && me.j.user === null && me.j.google === true && me.j.email === true, me.d);
    let r = await req('POST', '/api/compile', { code: 'int main(void){for(;;);}', target: 'stm32f103' }, guest);
    ok('a guest cannot build code (401, asks to sign in)', r.s === 401 && r.j.signin === true, r.d);
    r = await req('GET', '/api/account/progress', undefined, guest);
    ok('a guest has no saved progress (401)', r.s === 401);
    r = await req('POST', '/api/account/signin', { email: 'x@y.com', password: 'whatever12' }, guest, { 'X-PF': '' });
    ok('a POST without the X-PF header is refused (another site cannot send it)', r.s === 403);

    // sign up with email: nothing exists until the code is typed
    const a = {};
    r = await req('POST', '/api/account/signup', { name: 'Ravi', email: 'Ravi.Kumar@Gmail.com', password: 'short' }, a);
    ok('sign up: a short password is refused', r.s === 400 && /10 characters/.test(r.j.error), r.d);
    r = await req('POST', '/api/account/signup', { name: 'Ravi', email: 'Ravi.Kumar@Gmail.com', password: 'blue pill rocks' }, a);
    ok('sign up: a code is mailed', r.s === 200 && r.j.next === 'code' && !!lastCode('Ravi.Kumar@Gmail.com'), r.d);
    r = await req('POST', '/api/account/signin', { email: 'ravikumar@gmail.com', password: 'blue pill rocks' }, a);
    ok('before the code, there is no account to sign in to', r.s === 401);
    r = await req('POST', '/api/account/verify', { email: 'ravikumar@gmail.com', code: '000000' === lastCode('Ravi.Kumar@Gmail.com') ? '111111' : '000000' }, a);
    ok('a wrong code is refused', r.s === 400 && /not right/.test(r.j.error), r.d);
    r = await req('POST', '/api/account/verify', { email: 'ravi.kumar+anything@gmail.com', code: lastCode('Ravi.Kumar@Gmail.com') }, a);
    ok('the right code (same mailbox written another way) creates the account and signs in', r.s === 200 && r.j.user.name === 'Ravi' && /pf_s=/.test(a.c || ''), r.d);
    r = await req('GET', '/api/account/me', undefined, a);
    ok('me: signed in as Ravi', r.j.user && r.j.user.email === 'Ravi.Kumar@Gmail.com' && r.j.user.password === true);
    r = await req('POST', '/api/account/signup', { name: 'Ravi 2', email: 'RAVIKUMAR@gmail.com', password: 'another one here' }, {});
    ok('no duplicates: the same mailbox cannot sign up again', r.s === 409 && r.j.exists === true, r.d);

    // building code and progress
    r = await req('POST', '/api/compile', { code: 'int main(void){for(;;);}', target: 'stm32f103' }, a);
    ok('signed in, the code builds', r.s === 200 && r.j.ok === true, (r.d || '').slice(0, 200));
    r = await req('GET', '/api/account/progress', undefined, a);
    ok('progress starts empty at revision 0', r.s === 200 && r.j.rev === 0 && Object.keys(r.j.doc.lessons).length === 0, r.d);
    r = await req('PUT', '/api/account/progress', { base: 0, doc: { lessons: { lpc1768: ['1.1', '1.2'] }, code: { 'pr-blink--bluepill': 'int main(){}' } } }, a);
    ok('a save on the latest revision replaces the copy: revision 1', r.s === 200 && r.j.rev === 1 && r.j.merged === false && r.j.doc.lessons.lpc1768.length === 2, r.d);
    r = await req('PUT', '/api/account/progress', { base: 1, doc: { lessons: { lpc1768: ['1.1'] } } }, a);
    ok('a lesson un-ticked on the latest revision stays un-ticked', r.j.rev === 2 && r.j.doc.lessons.lpc1768.length === 1, r.d);
    r = await req('PUT', '/api/account/progress', { base: 1, doc: { lessons: { lpc1768: ['1.3'] } } }, a);
    ok('a save from another device based on an older revision is merged, not lost', r.j.rev === 3 && r.j.merged === true && r.j.doc.lessons.lpc1768.includes('1.1') && r.j.doc.lessons.lpc1768.includes('1.3'), r.d);
    r = await req('PUT', '/api/account/progress', { base: 3, doc: { code: { big: 'x'.repeat(50000) } } }, a);
    ok('saved code is capped at 20 000 characters a file', r.j.doc.code.big.length === 20000);

    // sign out, sign in
    r = await req('POST', '/api/account/signout', {}, a);
    r = await req('GET', '/api/account/me', undefined, a);
    ok('signed out', r.j.user === null);
    r = await req('POST', '/api/account/signin', { email: 'ravi.kumar@gmail.com', password: 'wrong password' }, a);
    ok('a wrong password is refused without saying which part is wrong', r.s === 401 && /email or the password/.test(r.j.error));
    r = await req('POST', '/api/account/signin', { email: 'ravi.kumar@gmail.com', password: 'blue pill rocks' }, a);
    ok('the right password signs in', r.s === 200 && /pf_s=/.test(a.c || ''));

    // forgotten password
    const b = {};
    r = await req('POST', '/api/account/reset/start', { email: 'nobody@example.com' }, b);
    ok('reset for an unknown email answers the same (nobody learns who has an account), and mails nothing', r.s === 200 && !lastCode('nobody@example.com'));
    r = await req('POST', '/api/account/reset/start', { email: 'ravikumar@gmail.com' }, b);
    const rc = lastCode('Ravi.Kumar@Gmail.com');
    r = await req('POST', '/api/account/reset/finish', { email: 'ravikumar@gmail.com', code: rc, password: 'a new long password' }, b);
    ok('reset with the code sets the new password and signs in', r.s === 200 && /pf_s=/.test(b.c || ''), r.d);
    r = await req('GET', '/api/account/me', undefined, a);
    ok('a new password signs out the other devices', r.j.user === null);
    r = await req('POST', '/api/account/signin', { email: 'ravikumar@gmail.com', password: 'a new long password' }, {});
    ok('the new password works', r.s === 200);

    // Google
    r = await req('GET', '/api/account/google/start?next=/practice/', undefined, guest);
    const loc = new URL(r.h.location || 'http://x/');
    ok('Google: start goes to Google with our client id and a state', r.s === 302 && loc.port === String(GPORT) && loc.searchParams.get('client_id') === 'cid' && !!loc.searchParams.get('state') && /pf_g=/.test(guest.c || ''), r.h.location);
    const state = loc.searchParams.get('state');
    r = await req('GET', '/api/account/google/callback?state=wrong&code=' + encodeURIComponent('meena@gmail.com|yes'), undefined, guest);
    ok('Google: a wrong state is refused', r.s === 302 && /error=google/.test(r.h.location));
    r = await req('GET', '/api/account/google/start?next=/practice/', undefined, guest);
    const st2 = new URL(r.h.location).searchParams.get('state');
    r = await req('GET', '/api/account/google/callback?state=' + st2 + '&code=' + encodeURIComponent('Meena.S@gmail.com|no'), undefined, guest);
    ok('Google: an email Google has not checked is refused', r.s === 302 && /error=google/.test(r.h.location));
    r = await req('GET', '/api/account/google/start?next=/practice/', undefined, guest);
    const st3 = new URL(r.h.location).searchParams.get('state');
    r = await req('GET', '/api/account/google/callback?state=' + st3 + '&code=' + encodeURIComponent('Meena.S@gmail.com|yes'), undefined, guest);
    ok('Google: a new account, signed in, back to the page the student came from', r.s === 302 && r.h.location === '/practice/' && /pf_s=/.test(guest.c || ''), r.h.location);
    r = await req('GET', '/api/account/me', undefined, guest);
    ok('Google: the account has a name and no password', r.j.user && r.j.user.google === true && r.j.user.password === false && r.j.user.name === 'G User', r.d);
    r = await req('POST', '/api/account/signup', { name: 'Meena', email: 'meenas@gmail.com', password: 'my long password' }, {});
    ok('no duplicates: email sign-up for a Google account is refused and says to use Google', r.s === 409 && /Google/.test(r.j.error), r.d);
    // Google with the mailbox of the email account: the same account
    const c = {};
    r = await req('GET', '/api/account/google/start?next=/', undefined, c);
    const st4 = new URL(r.h.location).searchParams.get('state');
    r = await req('GET', '/api/account/google/callback?state=' + st4 + '&code=' + encodeURIComponent('ravi.kumar@gmail.com|yes'), undefined, c);
    r = await req('GET', '/api/account/progress', undefined, c);
    ok('no duplicates: Google with the email account\'s mailbox opens that same account (its progress is there)', r.s === 200 && r.j.rev === 4 && r.j.doc.code.big && r.j.doc.code.big.length === 20000, (r.d || '').slice(0, 200));
    r = await req('GET', '/api/account/google/start?next=//evil.example/', undefined, {});
    const st5 = new URL(r.h.location).searchParams.get('state'), d5 = { c: r.h['set-cookie'][0].split(';')[0] };
    r = await req('GET', '/api/account/google/callback?state=' + st5 + '&code=' + encodeURIComponent('meena.s@gmail.com|yes'), undefined, d5);
    ok('Google: a "next" pointing at another site is replaced by the home page', r.s === 302 && r.h.location === '/', r.h.location);
    ok('store: only hashes of passwords, sessions and codes are kept', (() => { const d = fs.readFileSync(dataFile, 'utf8'); return !/blue pill rocks|a new long password/.test(d) && /scrypt\$/.test(d); })());
    // a server with neither Google nor email codes set up: nobody could make an account, so nothing is locked
    srv.kill(); await sleep(300);
    const env2 = Object.assign({}, env, { PF_DATA_FILE: dataFile + '2' }); delete env2.GOOGLE_CLIENT_ID; delete env2.GOOGLE_CLIENT_SECRET; delete env2.PF_MAIL_LOG;
    let log2 = ''; const srv2 = cp.spawn('node', ['server.js'], { cwd: root, env: env2, stdio: ['ignore', 'pipe', 'pipe'] });
    srv2.stdout.on('data', c => log2 += c); srv2.stderr.on('data', c => log2 += c);
    for (let i = 0; i < 200 && !/\[accounts\] Google/.test(log2); i++) await sleep(100);
    try {
      ok('no sign-in set up: the server says building stays open', /building code open to everyone \(no way to sign in is set up yet\)/.test(log2), log2.slice(-300));
      r = await req('GET', '/api/account/me', undefined, {});
      ok('no sign-in set up: me says accounts are off', r.j.ok && r.j.on === false && r.j.google === false && r.j.email === false, r.d);
      r = await req('POST', '/api/compile', { code: 'int main(void){for(;;);}', target: 'stm32f103' }, {});
      ok('no sign-in set up: a guest can still build code', r.s === 200 && r.j.ok === true, (r.d || '').slice(0, 200));
    } finally { srv2.kill(); try { fs.unlinkSync(dataFile + '2'); } catch (e) {} }
  } catch (e) { ok('no crash', false, e.stack); }
  finally { srv.kill(); gsrv.close(); try { fs.unlinkSync(dataFile); } catch (e) {} }
  console.log(`\n${pass} passed, ${failc} failed`);
  process.exit(failc ? 1 : 0);
})();
