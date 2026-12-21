// The admin end to end through HTTP, against the real server with a file store: first password, sign-in, roles, the safety checks
// (header, origin, cookie, rate limit), writing and publishing a lesson (the website changes), courses, Community flags and invites.
// With DATABASE_URL set (tests/t_admin_pg.js does that), the same checks run against PostgreSQL.
const cp = require('child_process'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const root = path.join(__dirname, '..'), PORT = 3600 + Math.floor(Math.random() * 300);
let P = 0, F = 0; const ok = (n, c, d) => { if (c) { P++; console.log('PASS ' + n); } else { F++; console.log('FAIL ' + n + (d !== undefined ? ' -> ' + String(d).slice(0, 300) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DB = process.env.DATABASE_URL || '', TAG = DB ? 'admin (postgres): ' : 'admin: ';
const dataFile = path.join(os.tmpdir(), 'pf-admin-test-' + process.pid + '.json');

function req(method, url, { body, cookie, headers = {}, admin = true } = {}) {
  return new Promise((res, rej) => {
    const b = body === undefined ? null : JSON.stringify(body);
    const h = Object.assign({}, admin ? { 'X-PF-Admin': '1' } : {}, b ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } : {}, cookie ? { Cookie: cookie } : {}, headers);
    const r = http.request({ port: PORT, path: url, method, headers: h }, x => {
      let d = ''; x.on('data', c => d += c);
      x.on('end', () => { let j = null; try { j = JSON.parse(d); } catch (e) {} res({ s: x.statusCode, h: x.headers, d, j, cookie: ((x.headers['set-cookie'] || [])[0] || '').split(';')[0] }); });
    });
    r.on('error', rej); r.end(b || undefined);
  });
}
const A = (m, u, o) => req(m, '/admin/api' + u, o);
const SAMPLE = (extra = '') => `# Blink
## What you will build
An LED that blinks.
## In simple words
A pin is a switch the program flips.${extra}
## How it works
The output driver joins the pin to 3.3 V or 0 V.
## The registers, explained
\`\`\`bits
FIO1DIR
18 DIR18 = 1 output
\`\`\`
## The code
\`\`\`c
#include "lpc17xx.h"
int main(void) { LPC_GPIO1->FIODIR |= 1u << 18; for (;;) { LPC_GPIO1->FIOPIN ^= 1u << 18; for (volatile int i = 0; i < 1000; i++); } }
\`\`\`
## Try it
[Open in simulator](/simulator/?example=lpc_blink)
## Mistakes the simulator catches
- No FIODIR: nothing lights.
## Check yourself
1. Which register makes a pin an output?`;

(async () => {
  let log = '';
  const env = Object.assign({}, process.env, { PORT: String(PORT), PF_DATA_FILE: dataFile, ADMIN_EMAIL: 'Owner@Example.com', ADMIN_PASSWORD: '', PF_CONTENT_SKIP: 'lpc1768-12-1,lpc1768-12-2' });   // the two lessons this test writes itself
  if (DB) env.DATABASE_URL = DB; else delete env.DATABASE_URL;
  const srv = cp.spawn('node', ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', c => log += c); srv.stderr.on('data', c => log += c);
  try {
    for (let i = 0; i < 150 && !/\[admin\] (ready|could not start)/.test(log); i++) await sleep(100);
    ok(TAG + 'the admin starts', /\[admin\] ready/.test(log), log.slice(-400));
    const tok = (log.match(/#setup=([\w-]+)/) || [])[1];
    ok(TAG + 'without ADMIN_PASSWORD a one-time setup link is printed for the owner', !!tok && /owner@example\.com/.test(log));
    let r = await A('GET', '/session');
    ok(TAG + 'session: nobody signed in, setup waiting, store kind shown', r.j && r.j.user === null && r.j.setupWaiting === true && r.j.store === (DB ? 'postgres' : 'file'), r.d);
    r = await A('GET', '/dashboard'); ok(TAG + 'signed-in pages answer 401 without a session', r.s === 401);
    r = await A('POST', '/setup', { body: { token: 'x'.repeat(43), password: 'long enough pw' } }); ok(TAG + 'a wrong setup token is refused', r.s === 400);
    r = await A('POST', '/setup', { body: { token: tok, password: 'short' } }); ok(TAG + 'a short password is refused', r.s === 400 && /10/.test(r.j.error), r.d);
    r = await A('POST', '/setup', { body: { token: tok, name: 'Owner', password: 'owner password 1' } });
    const owner = r.cookie;
    ok(TAG + 'setup sets the password and signs in', r.s === 200 && r.j.user.role === 'admin' && /^pf_admin=/.test(owner), r.d);
    const sc = r.h['set-cookie'][0];
    ok(TAG + 'the cookie is HttpOnly, SameSite=Strict and only for /admin', /HttpOnly/.test(sc) && /SameSite=Strict/.test(sc) && /Path=\/admin/.test(sc), sc);
    r = await A('POST', '/setup', { body: { token: tok, password: 'another password' } }); ok(TAG + 'the setup link works only once', r.s === 400);

    // the safety checks on every change
    r = await A('PUT', '/me', { body: { name: 'x' }, cookie: owner, admin: false }); ok(TAG + 'a change without the X-PF-Admin header is refused', r.s === 403, r.s);
    r = await A('PUT', '/me', { body: { name: 'x' }, cookie: owner, headers: { Origin: 'https://evil.example' } }); ok(TAG + 'a change from another site (Origin) is refused', r.s === 403, r.s);
    r = await A('GET', '/dashboard', { cookie: 'pf_admin=' + 'A'.repeat(43) }); ok(TAG + 'a made-up session cookie does not work', r.s === 401);
    r = await A('PUT', '/me', { body: { name: 'Site Owner' }, cookie: owner }); ok(TAG + 'the owner can change their name', r.s === 200 && r.j.user.name === 'Site Owner', r.d);
    r = await A('POST', '/login', { body: { email: 'owner@example.com', password: 'wrong password' } }); ok(TAG + 'a wrong password is refused', r.s === 401);
    r = await A('POST', '/login', { body: { email: 'OWNER@example.com ', password: 'owner password 1', keep: true } });
    ok(TAG + 'sign-in works with any capitals in the email; "keep me signed in" sets a 30-day cookie', r.s === 200 && /Max-Age=2592000/.test(r.h['set-cookie'][0]), r.d);
    r = await req('GET', '/admin/'); ok(TAG + 'the admin page is sent with a strict Content-Security-Policy and no caching', r.s === 200 && /script-src 'self'/.test(r.h['content-security-policy'] || '') && r.h['x-frame-options'] === 'DENY' && /no-store/.test(r.h['cache-control']), JSON.stringify(r.h));
    r = await req('GET', '/api/health'); ok(TAG + '/api/health still works and reports the admin', r.j && r.j.admin === 'ready', r.d);

    // lessons
    r = await A('GET', '/articles?course=lpc1768', { cookie: owner });
    const written = fs.readdirSync(path.join(root, 'content/lpc1768')).filter(f => f.endsWith('.md') && !/^lpc1768-12-[12]\.md$/.test(f)).length;   // without the two lessons skipped above
    ok(TAG + `the LPC1768 course has its 106 lessons; the ${written} written in the repository are imported as published`, r.j && r.j.rows.length === 106 && r.j.rows.filter(x => x.status === 'published').length === written && r.j.rows.filter(x => x.status === 'none').length === 106 - written, r.j && r.j.rows.length);
    const L1 = 'lpc1768-12-1', L2 = 'lpc1768-12-2', P1 = '/courses/lpc1768/dma/12-1/';   // the admin is started as if these two were not written (PF_CONTENT_SKIP)
    ok(TAG + 'the two lessons this test writes are not written yet', r.j.rows.find(x => x.id === L1).status === 'none' && r.j.rows.find(x => x.id === L2).status === 'none');
    {   // Module 12 is a paid module: make it free, so its lesson pages show their text
      const cc = (await A('GET', '/courses/lpc1768', { cookie: owner })).j.course; cc.parts[2].modules[0].free = true;
      r = await A('PUT', '/courses/lpc1768', { body: { title: cc.title, price: cc.price, parts: cc.parts }, cookie: owner });
      ok(TAG + 'a module can be made free', r.s === 200 && r.j.course.parts[2].modules[0].free === true, r.d.slice(0, 200));
    }
    r = await A('POST', '/sort', { body: { text: SAMPLE() }, cookie: owner });
    ok(TAG + 'a pasted article is sorted into all 8 sections', r.j && r.j.found.length === 8 && /lpc17xx/.test(r.j.sections.code), r.d);
    const secs = r.j.sections;
    r = await A('PUT', '/articles/' + L1 + '', { body: { sections: secs }, cookie: owner });
    ok(TAG + 'saving a lesson works; it starts as a draft', r.s === 200 && r.j.article.status === 'draft', r.d);
    let base = r.j.article.updated;
    r = await A('POST', '/articles/' + L1 + '/status', { body: { status: 'published' }, cookie: owner });
    ok(TAG + 'a lesson whose code was never built cannot be published', r.s === 400 && /built/.test(r.j.error), r.d);
    r = await A('POST', '/articles/' + L1 + '/build', { cookie: owner });
    ok(TAG + 'the lesson code is built with the LPC1768 compiler', r.j && r.j.build.ok && r.j.build.size > 100, r.d);
    r = await A('PUT', '/articles/' + L1 + '', { body: { sections: secs, ranOk: true, baseUpdated: 'an old time' }, cookie: owner });
    ok(TAG + 'saving over somebody else\'s newer save is refused', r.s === 409, r.s);
    r = await A('GET', '/articles/' + L1 + '', { cookie: owner }); base = r.j.article.updated;
    r = await A('PUT', '/articles/' + L1 + '', { body: { sections: secs, ranOk: true, baseUpdated: base, video: 'javascript:alert(1)' }, cookie: owner });
    ok(TAG + 'a video link that is not http(s) is refused', r.s === 400, r.s);
    r = await A('PUT', '/articles/' + L1 + '', { body: { sections: secs, ranOk: true, baseUpdated: base, video: 'no-such-video' }, cookie: owner });
    ok(TAG + 'a protected video name that does not exist is refused', r.s === 400 && /no protected video/.test(r.j.error), r.d);
    r = await A('GET', '/articles/' + L1 + '', { cookie: owner });
    ok(TAG + 'the editor lists the protected videos (media/)', r.j.videos.some(v => v.id === 'demo' && v.secs > 40 && /PinForge demo/.test(v.title)), r.j.videos);
    // a protected video by name: the lesson page shows the protected player
    r = await A('PUT', '/articles/' + L1 + '', { body: { sections: secs, ranOk: true, baseUpdated: base, video: 'demo' }, cookie: owner });
    ok(TAG + 'the build result is kept while the code does not change', r.j && r.j.article.codeOk && r.j.article.codeOk.ok && r.j.problems.length === 0, r.d);
    r = await A('POST', '/articles/' + L1 + '/status', { body: { status: 'published' }, cookie: owner });
    ok(TAG + 'a lesson with all sections and built code is published', r.s === 200 && r.j.article.status === 'published', r.d);
    let page = '';
    for (let i = 0; i < 60; i++) { await sleep(150); page = (await req('GET', P1)).d; if (page.includes('article class="md"')) break; }
    ok(TAG + 'the website shows the published lesson within seconds', page.includes('article class="md"') && page.includes('id="registers"') && page.includes('class="c-kw"') && page.includes('class="bit on"'), page.length);
    ok(TAG + 'the lesson page links its Try it button to the simulator', /href="\/simulator\/\?example=lpc_blink" class="btn md-sim"/.test(page));
    ok(TAG + 'the lesson page plays its protected video in the article (player, its scripts and styles)', page.includes('data-pfv="demo"') && page.includes('/assets/video-player.js') && page.includes('.pfv-stage'));
    const before = page;
    r = await A('GET', '/articles/' + L1 + '', { cookie: owner }); base = r.j.article.updated;
    const evil = SAMPLE('\n<script>alert(1)</script> <img src=x onerror=alert(2)> [link](javascript:alert(3))');
    const es = (await A('POST', '/sort', { body: { text: evil }, cookie: owner })).j.sections;
    r = await A('PUT', '/articles/' + L1 + '', { body: { sections: es, ranOk: true, baseUpdated: base }, cookie: owner });
    ok(TAG + 'changing only the text keeps the build result', r.j && r.j.article.codeOk && r.j.article.codeOk.ok, r.d);
    for (let i = 0; i < 60; i++) { await sleep(150); page = (await req('GET', P1)).d; if (page !== before) break; }
    ok(TAG + 'HTML and script in a lesson are shown as text, never run', page.includes('&lt;script&gt;alert(1)') && !/<script>alert/.test(page) && !/<img src=x/.test(page) && !/href="javascript/.test(page), page.length);
    r = await A('POST', '/preview', { body: { sections: es }, cookie: owner });
    ok(TAG + 'the editor preview is made safe the same way', r.j && r.j.html.includes('&lt;script&gt;') && !/<script/.test(r.j.html), r.d.slice(0, 200));
    r = await A('GET', '/articles/' + L1 + '/versions', { cookie: owner });
    ok(TAG + 'every save keeps a version', r.j && r.j.versions.length >= 3, r.d);
    const v = await A('GET', '/versions/' + encodeURIComponent(r.j.versions[r.j.versions.length - 1].id), { cookie: owner });
    ok(TAG + 'an old version can be read back', v.j && /lpc17xx/.test(v.j.version.sections.code), v.d);
    r = await A('POST', '/articles/' + L1 + '/status', { body: { status: 'hidden' }, cookie: owner });
    for (let i = 0; i < 60; i++) { await sleep(150); page = (await req('GET', P1)).d; if (!page.includes('article class="md"')) break; }
    ok(TAG + 'hiding a lesson takes its text off the website', r.s === 200 && !page.includes('article class="md"') && page.includes('being written'), page.length);
    r = await A('POST', '/articles/' + L1 + '/status', { body: { status: 'published' }, cookie: owner });

    // the team: an invite link, a writer, roles
    r = await A('POST', '/team/invite', { body: { email: 'Writer@Example.com', role: 'writer' }, cookie: owner });
    const link = r.j && r.j.link, itok = link && link.split('#invite=')[1];
    ok(TAG + 'an invite makes a link to send', r.s === 200 && /\/admin\/#invite=[\w-]{40,}$/.test(link || ''), r.d);
    r = await A('GET', '/invite/' + itok); ok(TAG + 'the invite link shows the email and role', r.j && r.j.email === 'writer@example.com' && r.j.role === 'writer', r.d);
    r = await A('POST', '/invite/' + itok, { body: { name: 'Wendy', password: 'writer password 1' } });
    const writer = r.cookie; ok(TAG + 'accepting the invite makes the account and signs in', r.s === 200 && r.j.user.role === 'writer' && !!writer, r.d);
    r = await A('POST', '/invite/' + itok, { body: { name: 'Again', password: 'writer password 1' } }); ok(TAG + 'an invite link works only once', r.s === 404);
    r = await A('PUT', '/articles/' + L2 + '', { body: { sections: secs }, cookie: writer }); ok(TAG + 'a writer can write a lesson', r.s === 200, r.d);
    r = await A('POST', '/articles/' + L2 + '/status', { body: { status: 'review' }, cookie: writer }); ok(TAG + 'a writer can send it for review', r.s === 200 && r.j.article.status === 'review', r.d);
    r = await A('POST', '/articles/' + L2 + '/status', { body: { status: 'published' }, cookie: writer }); ok(TAG + 'a writer cannot publish', r.s === 403, r.s);
    r = await A('PUT', '/articles/' + L1 + '', { body: { sections: secs }, cookie: writer }); ok(TAG + 'a writer cannot change a published lesson', r.s === 403, r.s);
    r = await A('DELETE', '/articles/' + L2 + '', { cookie: writer }); ok(TAG + 'a writer cannot delete', r.s === 403, r.s);
    r = await A('POST', '/team/invite', { body: { email: 'x@example.com', role: 'admin' }, cookie: writer }); ok(TAG + 'a writer cannot invite people', r.s === 403, r.s);
    r = await A('GET', '/team', { cookie: writer }); ok(TAG + 'a writer sees the team but not the invite links', r.s === 200 && r.j.users.length === 2 && r.j.invites.length === 0, r.d);
    r = await A('PUT', '/team/writer%40example.com', { body: { role: 'editor' }, cookie: owner }); ok(TAG + 'the admin can make the writer an editor', r.s === 200 && r.j.user.role === 'editor', r.d);
    r = await A('POST', '/articles/' + L2 + '/status', { body: { status: 'published' }, cookie: writer });
    ok(TAG + 'as editor the same person can now publish (after the build check)', r.s === 400 && /built/.test(r.j.error), r.d);
    r = await A('PUT', '/team/owner%40example.com', { body: { role: 'writer' }, cookie: owner }); ok(TAG + 'the owner always stays admin', r.s === 400, r.s);
    r = await A('PUT', '/team/writer%40example.com', { body: { status: 'disabled' }, cookie: owner });
    r = await A('GET', '/dashboard', { cookie: writer }); ok(TAG + 'turning someone off signs them out at once', r.s === 401, r.s);
    r = await A('POST', '/login', { body: { email: 'writer@example.com', password: 'writer password 1' } }); ok(TAG + 'a turned-off person cannot sign in', r.s === 401, r.s);
    r = await A('DELETE', '/team/writer%40example.com', { cookie: owner }); ok(TAG + 'the admin can remove someone', r.s === 200, r.d);

    // courses: rename, add a lesson; the ids (and so the text) stay with their lessons
    r = await A('GET', '/courses/lpc1768', { cookie: owner });
    const c = r.j.course, m12 = c.parts[2].modules[0];   // Module 12, where this test wrote lesson 12.1
    m12.lessons[0].title = 'What DMA does (renamed)'; m12.lessons.push({ title: 'A brand new lesson', type: 'article', minutes: 7 });
    r = await A('PUT', '/courses/lpc1768', { body: { title: c.title, price: c.price, parts: c.parts }, cookie: owner });
    const mm = r.j && r.j.course.parts[2].modules[0];
    ok(TAG + 'a course can be changed: rename and add a lesson; numbers follow the order', r.s === 200 && mm.lessons[0].id === L1 && mm.lessons[0].title === 'What DMA does (renamed)' && mm.lessons[mm.lessons.length - 1].n === '12.' + mm.lessons.length && !!mm.lessons[mm.lessons.length - 1].id, r.d.slice(0, 300));
    for (let i = 0; i < 60; i++) { await sleep(150); page = (await req('GET', '/courses/lpc1768/dma/')).d; if (page.includes('A brand new lesson')) break; }
    ok(TAG + 'the website shows the changed course', page.includes('A brand new lesson') && page.includes('What DMA does (renamed)'), page.length);
    r = await A('GET', '/articles/' + L1, { cookie: owner }); ok(TAG + 'the renamed lesson keeps its text', r.j && r.j.article && r.j.article.status === 'published' && r.j.lesson.title === 'What DMA does (renamed)', r.d.slice(0, 200));
    r = await A('PUT', '/courses/lpc1768', { body: { parts: [{ title: 'P', modules: [{ title: 'M', lessons: [{ id: L1, title: 'a' }, { id: L1, title: 'b' }] }] }] }, cookie: owner });
    ok(TAG + 'the same lesson twice in a course is refused', r.s === 400, r.s);

    // Community projects
    r = await A('GET', '/projects', { cookie: owner });
    const pr = r.j.projects.find(x => x.board === 'lpc1768');
    ok(TAG + 'the Community projects are listed', r.j.projects.length > 20 && !!pr, r.j.projects.length);
    r = await A('PUT', '/projects/' + pr.id, { body: { hidden: true }, cookie: owner });
    for (let i = 0; i < 60; i++) { await sleep(150); page = (await req('GET', '/community/')).d; if (!page.includes('data-ex="' + pr.id + '"')) break; }
    ok(TAG + 'hiding a project takes it off the Community page', r.s === 200 && !page.includes('data-ex="' + pr.id + '"') && page.includes('data-ex='), page.length);

    // activity and the sign-in limit
    r = await A('GET', '/activity', { cookie: owner }); ok(TAG + 'the activity log lists the changes', r.j && r.j.items.some(a => a.action === 'published') && r.j.items.some(a => a.action === 'invited'), r.d.slice(0, 200));
    r = await A('POST', '/logout', { cookie: owner }); r = await A('GET', '/dashboard', { cookie: owner }); ok(TAG + 'signing out ends the session', r.s === 401, r.s);
    let last;
    for (let i = 0; i < 9; i++) last = await A('POST', '/login', { body: { email: 'owner@example.com', password: 'wrong ' + i } });
    ok(TAG + 'after 8 wrong passwords, sign-in waits 15 minutes', last.s === 429, last.s);
  } catch (e) { ok(TAG + 'no exception', false, e.stack); }
  finally { srv.kill(); await sleep(300); try { fs.unlinkSync(dataFile); } catch (e) {} }
  console.log(`${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
})();
