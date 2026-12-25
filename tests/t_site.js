// The website pages (tools/build-site.js): builds them into a temp folder, then checks every page, link and data block.
// Run: node tests/t_site.js
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
let pass = 0, fail = 0;
const ck = (n, c, d) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, d === undefined ? '' : JSON.stringify(d).slice(0, 400)); } };

const ROOT = path.resolve(__dirname, '..');
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-site-'));
process.env.PF_SITE_OUT = OUT;
const site = require(path.join(ROOT, 'tools/build-site.js'));
site.build();
// the simulator itself is built by tools/build.js; link checks treat it as present
fs.mkdirSync(path.join(OUT, 'simulator'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'simulator/index.html'), '<!doctype html>');

const pages = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (p !== path.join(OUT, 'admin')) walk(p); } else if (f === 'index.html') pages.push(p); } })(OUT);   // the admin (tests/t_admin.js) is not a site page
const rel = p => '/' + path.relative(OUT, path.dirname(p)).split(path.sep).join('/') + (path.dirname(p) === OUT ? '' : '/');
const C = site.COURSES || site.DATA.courses;
const lpc = C.find(c => c.slug === 'lpc1768');
const nLessons = C.reduce((a, c) => a + (c.parts ? c.parts.reduce((b, p) => b + p.modules.reduce((x, m) => x + m.lessons.length, 0), 0) : 0), 0);
const nModules = C.reduce((a, c) => a + (c.parts ? c.parts.reduce((b, p) => b + p.modules.length, 0) : 0), 0);
// home, community, reference, simulator/new, debugger, courses list, one page per course, module and lesson (+ the stand-in simulator),
// the two Practice pages, the sign-in page, the privacy policy and the protected video demo
// + one Reference page per part and board (content/reference/*.md, tools/reference-site.js) + About and Contact
const nRef = fs.readdirSync(path.join(__dirname, '../content/reference')).filter(f => f.endsWith('.md')).length;
const want = 5 + 1 + 1 + 1 + C.length + nModules + nLessons + 1 + 2 + 1 + nRef + 2;   // + the sign-in page + the privacy policy + /videos/demo/
ck(`page count: ${pages.length} pages (5 site pages, sign-in, privacy policy, courses list, ${C.length} courses, ${nModules} modules, ${nLessons} lessons, simulator, 2 practice, video demo, ${nRef} reference, about, contact)`, pages.length === want, { got: pages.length, want });

// every page: a full HTML shell with the theme script before the stylesheet, a title, the site script
const bad = [];
for (const p of pages) {
  if (p.endsWith('simulator/index.html')) continue;
  const s = fs.readFileSync(p, 'utf8');
  const t = s.indexOf("localStorage.getItem('pf-theme')"), css = s.indexOf('/assets/site.css');
  if (!/^<!doctype html>/i.test(s) || t < 0 || css < 0 || t > css || !/<title>[^<]+<\/title>/.test(s) || !s.includes('/assets/site.js')) bad.push(rel(p));
}
ck('every page: doctype, title, theme set before the CSS loads (no flash), site.js', bad.length === 0, bad);

// data blocks parse
const badData = [];
for (const p of pages) {
  const m = fs.readFileSync(p, 'utf8').match(/<script type="application\/json" id="pf-data">([\s\S]*?)<\/script>/);
  if (m) { try { JSON.parse(m[1]); } catch (e) { badData.push(rel(p)); } }
}
ck('every embedded data block is valid JSON', badData.length === 0, badData);

// every internal link and image points at a file that exists
const broken = new Set();
for (const p of pages) {
  const s = fs.readFileSync(p, 'utf8');
  for (const m of s.matchAll(/(?:href|src)="(\/[^"#]*)(?:#[^"]*)?"/g)) {
    let u = m[1].split('?')[0];
    if (u.startsWith('//') || u.startsWith('/api/')) continue;   // the server's own answers (sign-in with Google)
    const f = path.join(OUT, decodeURIComponent(u.endsWith('/') ? u + 'index.html' : u));
    if (!fs.existsSync(f)) broken.add(rel(p) + ' -> ' + m[1]);
  }
}
ck('no broken internal links or images', broken.size === 0, [...broken].slice(0, 10));

// links into the simulator name real examples and boards
const EXS = (() => { const src = fs.readFileSync(path.join(ROOT, 'src/ui/examples-data.js'), 'utf8'); const ctx = {}; vm.runInNewContext(src + ';this.EXS=EXS', ctx); return ctx.EXS; })();
const exIds = new Set(EXS.map(e => e.id)), badEx = new Set();
for (const p of pages) {
  const s = fs.readFileSync(p, 'utf8');
  for (const m of s.matchAll(/href="\/simulator\/(?:new\/)?\?([^"]*)"/g)) {
    const q = new URLSearchParams(m[1].replace(/&amp;/g, '&'));
    if (q.get('example') && !exIds.has(q.get('example'))) badEx.add(rel(p) + ' example=' + q.get('example'));
    if (q.get('board') && !['bluepill', 'lpc1768'].includes(q.get('board'))) badEx.add(rel(p) + ' board=' + q.get('board'));
  }
}
ck('every simulator link names an example that exists', badEx.size === 0, [...badEx]);

// Practice: /practice/ lists every practice problem once, in order, each linking to a variant the simulator has; the topic counts add up;
// every site page's header links to it
{
  const ctx = {}; vm.runInNewContext(['problems-data.js', 'practice-data.js'].map(f => fs.readFileSync(path.join(ROOT, 'src/ui', f), 'utf8')).join('\n;\n') + ';this.P=PROBLEMS;this.M=PRACTICE_META', ctx);
  const pl = fs.readFileSync(path.join(OUT, 'practice/index.html'), 'utf8');
  const rows = [...pl.matchAll(/<a class="px-row" data-p="([^"]+)"[^>]*href="\/simulator\/\?problem=([^"&]+)&amp;board=([a-z0-9]+)">\s*<span>[\s\S]*?<b>(\d+)\. /g)].map(m => ({ id: m[1], link: m[2], board: m[3], n: +m[4] }));
  ck(`Practice: all ${ctx.M.length} problems listed in order, each opening a problem the simulator has on that board`, rows.length === ctx.M.length && rows.every((r, i) => r.id === ctx.M[i].id && r.n === i + 1 && r.link === r.id && ctx.P[r.id + '--' + r.board]), rows.slice(0, 3));
  const tc = [...pl.matchAll(/<button type="button" data-topic="([^"]*)"[^>]*>[^<]*<i>(\d+)<\/i>/g)].map(m => [m[1], +m[2]]);
  ck('Practice: the topic counts add up to the number of problems', tc.length > 2 && tc[0][1] === ctx.M.length && tc.slice(1).reduce((a, x) => a + x[1], 0) === ctx.M.length, tc);
  ck('Practice: every problem has a board, and one-board problems say why', ctx.M.every(m => m.boards.length && (m.boards.length > 1 || m.why)));
  const pp = fs.readFileSync(path.join(OUT, 'practice/progress/index.html'), 'utf8');
  ck('Practice: the progress page has the solved ring, the year grid, badges and recent solves', ['id="pxring"', 'id="pxheat"', 'id="pxbadges"', 'id="pxrecent"'].every(x => pp.includes(x)));
  const noNav = pages.filter(p => !p.endsWith('simulator/index.html') && !/<a class="nl" href="\/practice\/"/.test(fs.readFileSync(p, 'utf8')) && /data-pf-header/.test(fs.readFileSync(p, 'utf8'))).map(rel);
  ck('every page header links to Practice', noNav.length === 0, noNav.slice(0, 5));
}

// the examples live on the Community page: one card per example (not the blank one), with its board, opening it in the simulator;
// the New project dialog has no example list any more
const cm = fs.readFileSync(path.join(OUT, 'community/index.html'), 'utf8'), np = fs.readFileSync(path.join(OUT, 'simulator/new/index.html'), 'utf8');
const cards = [...cm.matchAll(/<article class="card" data-ex="([^"]+)" data-exboard="([^"]+)"[\s\S]*?href="\/simulator\/\?example=([^"]+)"/g)].map(m => ({ id: m[1], board: m[2], link: decodeURIComponent(m[3]) }));
const exWant = EXS.filter(e => e.id !== 'blank');
ck(`Community: all ${exWant.length} examples have a card with their board and an "Open in simulator" link to themselves`, cards.length === exWant.length && exWant.every(e => cards.some(c => c.id === e.id && c.board === (e.board || 'bluepill') && c.link === e.id)), cards.length);
const pics = [...cm.matchAll(/<article class="card" data-ex="([^"]+)"[^>]*><div class="th"><img src="\/assets\/img\/(example-[^"]+\.webp)"/g)];
ck('Community: every example card shows its circuit picture, and the picture file is there (tools/build-thumbs.js)', pics.length === exWant.length && pics.every(m => m[2] === 'example-' + m[1] + '.webp' && fs.existsSync(path.join(OUT, 'assets/img', m[2]))), pics.length);
ck('New project dialog: no example picker, a link to the examples in Community', !/data-examples/.test(np) && /href="\/community\/#examples"/.test(np));

// course structure: lessons numbered in order, open = free module or preview, locked lessons link to their page not the simulator
const lpcData = JSON.parse(fs.readFileSync(path.join(OUT, 'courses/lpc1768/index.html'), 'utf8').match(/id="pf-data">([\s\S]*?)<\/script>/)[1]).course;
ck('LPC1768 course: 106 lessons, 32 labs, 15 modules (Module 0 to 14)', lpcData.lessons.length === 106 && lpcData.lessons.filter(l => l.type === 'lab').length === 32 && lpcData.modules.length === 15 && lpcData.modules[0].n === 0);
const freeMods = new Set(lpc.parts.flatMap(p => p.modules).filter(m => m.free).map(m => m.n));
ck('only lessons in free modules (and previews) are open', lpcData.lessons.every(l => l.open === (freeMods.has(l.m) || !!lpc.parts.flatMap(p => p.modules).flatMap(m => m.lessons).find(x => x.n === l.n).preview)));
ck('locked lessons never link into the simulator', lpcData.lessons.filter(l => !l.open).every(l => !l.go.startsWith('/simulator')));
const lpcLessons = lpc.parts.flatMap(p => p.modules).flatMap(m => m.lessons), withProblem = n => !!(lpcLessons.find(x => x.n === n) || {}).problem;
ck('open labs with a problem open the simulator in problem mode; the others open their lesson page', lpcData.lessons.filter(l => l.open && l.type === 'lab').every(l => withProblem(l.n) ? /^\/simulator\/\?problem=lpc1768-\d+-\d+$/.test(l.go) : l.go === l.url), lpcData.lessons.filter(l => l.open && l.type === 'lab').map(l => l.go));

// a module page lists each of its lessons once; lesson pages link to their neighbours; a paid lesson is locked
const gpio = fs.readFileSync(path.join(OUT, 'courses/lpc1768/gpio-outputs/index.html'), 'utf8');
ck('Module 1 page: lessons 1.1 to 1.6 listed once each, in lesson and lab steps', (gpio.match(/data-acc="s\d"/g) || []).length === 2 && ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6'].every(n => (gpio.match(new RegExp(`data-ls="${n.replace('.', '\\.')}"`, 'g')) || []).length === 1));
const l13 = fs.readFileSync(path.join(OUT, 'courses/lpc1768/gpio-outputs/1-3/index.html'), 'utf8');
ck('lesson 1.3: a text lesson whose next lesson is 1.4', l13.includes('href="/courses/lpc1768/gpio-outputs/1-4/"') && /Lesson · 10 min/.test(l13));
const locked = fs.readFileSync(path.join(OUT, 'courses/lpc1768/interrupts/5-2/index.html'), 'utf8');
ck('a paid lesson page (5.2) shows the locked card, no Mark as done and no simulator link', locked.includes('This lesson is in a paid module') && !locked.includes('data-markdone') && !locked.includes('href="/simulator/?'));

// no page still talks about the old single-page location
const old = pages.filter(p => fs.readFileSync(p, 'utf8').includes('public/index.html')).map(rel);
ck('no page mentions public/index.html', old.length === 0, old);

// accounts: every page loads the account script (header button, sign-in card, saved progress); the header's Log in opens the sign-in page
const noAcc = pages.filter(p => !/simulator\/index\.html$/.test(p) && !fs.readFileSync(p, 'utf8').includes('<script src="/assets/account.js" defer></script>')).map(rel);
ck('every website page loads /assets/account.js', noAcc.length === 0, noAcc.slice(0, 5));
ck('the simulator page loads /assets/account.js too', fs.readFileSync(path.join(ROOT, 'public', 'simulator', 'index.html'), 'utf8').includes('<script src="/assets/account.js" defer></script>'));
const home = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8'), si = fs.readFileSync(path.join(OUT, 'signin', 'index.html'), 'utf8');
ck('the header Log in goes to /signin/', /<a class="pf-hx" href="\/signin\/"[^>]*>Log in<\/a>/.test(home));
ck('the sign-in page has the Google button, both forms and the code step', ['data-acc-google', 'data-form="signin"', 'data-form="signup"', 'data-form="code"', 'data-form="forgot"'].every(x => si.includes(x)));
const pv = fs.readFileSync(path.join(OUT, 'privacy', 'index.html'), 'utf8'), footerOf = h => (h.match(/<footer[\s\S]*?<\/footer>/) || [''])[0];
ck('the privacy policy page is built, with the site header and footer', /<h1>Privacy policy<\/h1>/.test(pv) && pv.includes('data-pf-header') && /<footer/.test(pv) && !/\{\{/.test(pv));
ck('the privacy policy covers Google user data, cookies, deletion and a contact', ['Google API Services User Data Policy', 'Limited Use', 'pf_s', 'pf_g', 'delete', 'mailto:'].every(x => pv.includes(x)));
ck('the Home footer, the Community footer, the course pages\' footer and the sign-in page link to /privacy/',
  [home, fs.readFileSync(path.join(OUT, 'community', 'index.html'), 'utf8'), fs.readFileSync(path.join(OUT, 'courses', 'index.html'), 'utf8'), pv].every(h => footerOf(h).includes('href="/privacy/"')) && si.includes('href="/privacy/"'));
ck('account.js and account.css are written', fs.existsSync(path.join(OUT, 'assets', 'account.js')) && /#pf-gate/.test(fs.readFileSync(path.join(OUT, 'assets', 'account.css'), 'utf8')));

fs.rmSync(OUT, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
