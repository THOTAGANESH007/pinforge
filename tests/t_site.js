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
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f === 'index.html') pages.push(p); } })(OUT);
const rel = p => '/' + path.relative(OUT, path.dirname(p)).split(path.sep).join('/') + (path.dirname(p) === OUT ? '' : '/');
const C = site.COURSES || site.DATA.courses;
const lpc = C.find(c => c.slug === 'lpc1768');
const nLessons = C.reduce((a, c) => a + (c.parts ? c.parts.reduce((b, p) => b + p.modules.reduce((x, m) => x + m.lessons.length, 0), 0) : 0), 0);
const nModules = C.reduce((a, c) => a + (c.parts ? c.parts.reduce((b, p) => b + p.modules.length, 0) : 0), 0);
// home, community, reference, simulator/new, debugger, courses list, one page per course, module and lesson (+ the stand-in simulator)
const want = 5 + 1 + C.length + nModules + nLessons + 1;
ck(`page count: ${pages.length} pages (5 site pages, courses list, ${C.length} courses, ${nModules} modules, ${nLessons} lessons, simulator)`, pages.length === want, { got: pages.length, want });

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
    if (u.startsWith('//')) continue;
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
ck('LPC1768 course: 72 lessons, 19 labs, 10 modules', lpcData.lessons.length === 72 && lpcData.lessons.filter(l => l.type === 'lab').length === 19 && lpcData.modules.length === 10);
const freeMods = new Set(lpc.parts.flatMap(p => p.modules).filter(m => m.free).map(m => m.n));
ck('only lessons in free modules (and previews) are open', lpcData.lessons.every(l => l.open === (freeMods.has(l.m) || !!lpc.parts.flatMap(p => p.modules).flatMap(m => m.lessons).find(x => x.n === l.n).preview)));
ck('locked lessons never link into the simulator', lpcData.lessons.filter(l => !l.open).every(l => !l.go.startsWith('/simulator')));
ck('open labs with a problem open the simulator in problem mode', lpcData.lessons.filter(l => l.open && l.type === 'lab').every(l => /^\/simulator\/\?problem=lpc1768-\d+-\d+$/.test(l.go)), lpcData.lessons.filter(l => l.open && l.type === 'lab').map(l => l.go));

// the GPIO module page shows its steps and the 2.4 lesson page shows the right neighbours
const gpio = fs.readFileSync(path.join(OUT, 'courses/lpc1768/gpio/index.html'), 'utf8');
ck('GPIO module: 4 steps, each lesson 2.1 to 2.8 listed once', (gpio.match(/data-acc="s\d"/g) || []).length === 4 && ['2.1', '2.2', '2.3', '2.4', '2.5', '2.6', '2.7', '2.8'].every(n => (gpio.match(new RegExp(`data-ls="${n.replace('.', '\\.')}"`, 'g')) || []).length === 1));
const l24 = fs.readFileSync(path.join(OUT, 'courses/lpc1768/gpio/2-4/index.html'), 'utf8');
ck('lesson 2.4: next lesson is 2.5, follow-along opens lpc_start', l24.includes('href="/courses/lpc1768/gpio/2-5/"') && l24.includes('/simulator/?example=lpc_start'));
const locked = fs.readFileSync(path.join(OUT, 'courses/lpc1768/interrupts/3-2/index.html'), 'utf8');
ck('a paid lesson page (3.2) shows the locked card, no Mark as done and no simulator link', locked.includes('This lesson is in a paid module') && !locked.includes('data-markdone') && !locked.includes('href="/simulator/?'));

// no page still talks about the old single-page location
const old = pages.filter(p => fs.readFileSync(p, 'utf8').includes('public/index.html')).map(rel);
ck('no page mentions public/index.html', old.length === 0, old);

fs.rmSync(OUT, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
