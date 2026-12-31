'use strict';
/* Builds the PinForge website into public/ from site/:
     site/pages/*.html      fixed pages (Home, Community, Reference, New project, Sign in, Privacy policy), and Debugger, which only sends to the simulator
     site/courses.json      every course, module and lesson; the templates below turn it into pages
     site/partials, css, img, theme.css, base.css, site.js
   No dependencies. Run:  node tools/build-site.js   (the simulator itself is built by tools/build.js) */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SITE = path.join(ROOT, 'site');
let PUB = process.env.PF_SITE_OUT || path.join(ROOT, 'public');
const read = f => fs.readFileSync(path.join(SITE, f), 'utf8');
let DATA = JSON.parse(read('courses.json'));
const HEADER = read('partials/header-courses.html'), FOOTER = read('partials/footer.html');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let written = [];
// published lesson articles by lesson id ({ html, video }) and the Community page flags of each example ({ hidden, featured })
let ARTICLES = {}, EXFLAGS = {};
const MD = require('../admin/md.js'), SEC = require('../admin/sections.js');

// ---------- page shell ----------
const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@600;700;800&amp;family=Inter:wght@400;500;600&amp;family=JetBrains+Mono:wght@400;500&amp;display=swap">';
// sets the theme before the page paints: the saved choice, else the system setting
const THEME_JS = "<script>(function(){var t;try{t=localStorage.getItem('pf-theme')}catch(e){}if(t!=='light'&&t!=='dark')t=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.setAttribute('data-pf-theme',t)})()</script>";
// ---------- fluid sizing: no layout is written for a particular screen. Big type, padding and gaps scale with the window width between a
// floor (on a narrow phone) and the designed size (on a wide screen), so every page adapts to whatever it is shown on.
// lo px on a 360 px wide screen, N px at 1280 px, then on growing at the same rate up to hi (default N)
const lerp = (N, lo, hi = N) => { const k = (N - lo) / (1280 - 360), b = lo - k * 360; return `clamp(${lo}px, ${+(k * 100).toFixed(3)}vw + ${+b.toFixed(2)}px, ${hi}px)`; };
function fluid(css) {
  return css
    .replace(/(font-size\s*:\s*)(\d+(?:\.\d+)?)px/g, (m, a, n) => +n >= 26 ? a + lerp(+n, Math.max(22, Math.round(n * 0.62)), Math.round(n * 1.15)) : m)
    // page-wide containers grow with big screens instead of staying a fixed strip in the middle
    .replace(/(max-width\s*:\s*)(\d+)px/g, (m, a, n) => +n >= 1200 ? `${a}clamp(${n}px, 86vw, ${Math.round(n * 1.34)}px)` : m)
    .replace(/((?:padding(?:-(?:top|right|bottom|left|inline|block))?|(?:row-|column-)?gap)\s*:\s*)([^;"}!]+)/g,
      (m, a, v) => a + v.replace(/(^|[\s,(])(\d+)px/g, (x, p, n) => +n >= 24 ? p + lerp(+n, Math.max(12, Math.round(n / 2))) : x));
}
// ---------- the header of every page. When its links do not fit on one line (measured in the page, whatever the screen), they move into a menu.
const HEADER_LOGO = HEADER.match(/<a href="\/"[\s\S]*?<\/a>/)[0], HEADER_THEME = HEADER.match(/<button type="button" data-pf-toggle[\s\S]*?<\/button>/)[0];
const HEADER_LEARN = HEADER.match(/<a href="#" style="display: inline-flex; align-items: center; gap: 10px; font-weight: 500[\s\S]*?My learning<\/a>/)[0];
const NAV = [['courses', '/courses/', 'Courses'], ['simulator', '/simulator/new/', 'Simulator'], ['practice', '/practice/', 'Practice'], ['community', '/community/', 'Community'], ['reference', '/reference/', 'Reference']];
const HEADER_FIT_JS = "<script>(function(){function fit(){var hs=document.querySelectorAll('[data-pf-header]');for(var i=0;i<hs.length;i++){var h=hs[i],n=h.querySelector('[data-pf-nav]');h.classList.remove('pf-compact');if(h.scrollWidth>h.clientWidth+1||n.scrollWidth>n.clientWidth+1)h.classList.add('pf-compact');else h.classList.remove('pf-open')}}window.pfHeaderFit=fit;fit();var t;addEventListener('resize',function(){cancelAnimationFrame(t);t=requestAnimationFrame(fit)});addEventListener('load',fit);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit)})()</script>";
function siteHeader(active, variant) {
  const links = NAV.map(([k, href, label]) => `<a class="nl" href="${href}"${k === active ? ' aria-current="page" style="color: var(--v10201a); box-shadow: inset 0 -3px 0 var(--v0e6b4f)"' : ''}>${label}</a>`).join('\n');
  const extras = variant === 'learn' ? HEADER_LEARN.replace('<a href="#" style="', '<a href="/signin/" class="pf-hx" style="')
    : `<a class="pf-hx" href="/signin/" style="color: var(--v33453e); text-decoration: none; font-weight: 500; padding: 0 12px; white-space: nowrap">Log in</a>\n<a class="pf-hx pf-start" href="/simulator/new/">Start free</a>`;
  const panel = NAV.map(([k, href, label]) => `<a href="${href}"${k === active ? ' aria-current="page"' : ''}>${label}</a>`).join('') +
    (variant === 'learn' ? '<a href="/signin/">My learning</a>' : '<a href="/signin/">Log in</a><a class="pf-cta" href="/simulator/new/">Start free</a>');
  return `<header data-pf-header>
${HEADER_LOGO}
<nav data-pf-nav aria-label="Main">
${links}
</nav>
<div style="flex: 1"></div>
${HEADER_THEME}
${extras}
<button type="button" class="pf-menu" data-pf-menu aria-expanded="false" aria-controls="pf-panel" aria-label="Menu"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 5h12M3 9h12M3 13h12"/></svg></button>
<nav class="pf-panel" id="pf-panel" aria-label="Menu">${panel}</nav>
</header>
${HEADER_FIT_JS}`;
}
// the address the site is reached at, for search engines and link previews (set PF_SITE_URL when the domain is bought)
const SITE_URL = (process.env.PF_SITE_URL || 'https://pinforge-ywtt.onrender.com').replace(/\/+$/, '');
const SITE_DESC = 'Learn embedded systems in your browser: a simulator that runs real ARM firmware on the LPC1768, STM32 Blue Pill and NUCLEO-F411RE, with courses, practice problems and community projects.';
const NOINDEX = /^(admin|videos|signin)\//;   // pages search engines need not list
function page(out, { title, css, bg, body, data, desc }) {
  desc = desc || SITE_DESC;
  const url = SITE_URL + '/' + out.replace(/index\.html$/, '');
  const pageCss = fluid(css.map(c => read('css/' + c + '.css')).join('\n')) + (bg ? `\nhtml,body{background:${bg}}` : '');
  body = body.replace(/style="([^"]*)"/g, (m, st) => 'style="' + fluid(st) + '"');
  // a table wider than the screen scrolls sideways in its own box (its words stay whole)
  body = body.replace(/<table\b/g, '<div class="pf-tw"><table').replace(/<\/table>/g, '</table></div>');
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="PinForge">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta name="twitter:card" content="summary">
${NOINDEX.test(out) ? '<meta name="robots" content="noindex">\n' : ''}${THEME_JS}
${FONTS}
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/site.css">
<style>${pageCss}</style>
</head>
<body>
<div class="pf-body">
${body}
</div>
${data ? `<script type="application/json" id="pf-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n` : ''}<script src="/assets/site.js" defer></script>
<script src="/assets/account.js" defer></script>
</body>
</html>
`;
  const f = path.join(PUB, out);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
  written.push(out);
}

// ---------- small markup pieces (copied from the design) ----------
const I = {
  arrow: s => `<svg width="${s || 16}" height="${s || 16}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"></path></svg>`,
  back: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M13 8H3M7 4L3 8l4 4"></path></svg>`,
  chev: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"></path></svg>`,
  lock: (s, w) => `<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${w}" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5"></rect><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"></path></svg>`,
  check: (s, w) => `<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${w}" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"></path></svg>`,
  playC: `<svg width="19" height="19" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6.2"></circle><path d="M6.6 5.6v4.8L10.4 8z"></path></svg>`,
  chip: `<svg width="19" height="19" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4.5" y="4.5" width="7" height="7" rx="1"></rect><path d="M6.5 2v2.5M9.5 2v2.5M6.5 11.5V14M9.5 11.5V14M2 6.5h2.5M2 9.5h2.5M11.5 6.5H14M11.5 9.5H14"></path></svg>`,
  play: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" fill="currentColor" stroke="none"></path></svg>`,
  file: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 1.5h5l3 3v10H4z"></path><path d="M9 1.5v3h3"></path></svg>`,
  down: `<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3.5 6L8 10.5 12.5 6"></path></svg>`,
  right: `<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"></path></svg>`,
};
const kick = t => `<span class="kick"><span style="width: 28px; height: 2px; background: var(--v0e6b4f)"></span>${t}</span>`;
const freeChip = t => `<span class="chip" style="background: var(--ve3f1eb); color: var(--v0a4f3b)">${t}</span>`;
const paidChip = (t = 'Paid') => `<span class="chip" style="background: var(--vf7ebe1); color: var(--v8a4a1c)">${t === 'Paid' ? I.lock(12, 1.8) : ''}${t}</span>`;
const doneChip = `<span class="chip" data-v="done" hidden style="background: var(--v0e6b4f); color: var(--vffffff)">${I.check(12, 2.2)}Done</span>`;
const progChip = `<span class="chip" data-v="progress" hidden style="background: var(--v10201a); color: var(--vffffff)">In progress</span>`;
// a progress bar the browser fills in from the saved progress (site.js): scope "course" or "mod:N", fmt uses {d} and {t}
function bar(scope, total, fmt, wrapStyle) {
  return `<div data-bar="${scope}" data-fmt="${esc(fmt)}"${wrapStyle ? ` style="${wrapStyle}"` : ''}><span style="display: flex; align-items: center; gap: 10px;"><span style="flex: 1; height: 6px; border-radius: 3px; background: var(--veef3f0)"><span data-fill style="display: block; width: 0%; height: 6px; border-radius: 3px; background: var(--v0e6b4f)"></span></span><span data-text style="font-size: 13px; color: var(--v4b5b55); white-space: nowrap">${esc(fmt.replace('{d}', 0).replace('{t}', total))}</span></span></div>`;
}
const btnPri = (href, label, attrs = '') => `<a href="${href}" class="btn"${attrs} style="background: var(--v0e6b4f); color: var(--vffffff)"><span data-label>${label}</span>${I.arrow()}</a>`;

// ---------- the course model ----------
let COURSES = DATA.courses;
const lessonSlug = n => n.replace('.', '-');
function prep(c) {
  c.url = `/courses/${c.slug}/`;
  c.modules = (c.parts || []).flatMap(p => p.modules);
  c.lessonsAll = [];
  for (const m of c.modules) {
    m.url = `${c.url}${m.slug}/`;
    for (const L of m.lessons) {
      L.module = m; L.url = `${m.url}${lessonSlug(L.n)}/`; L.id = L.id || `${c.slug}-${lessonSlug(L.n)}`;
      L.open = m.free || !!L.preview;                       // free module, or a free preview lesson
      L.go = L.type === 'lab' && L.problem && L.open ? `/simulator/?problem=${L.problem}` : L.url;  // where a row leads
      c.lessonsAll.push(L);
    }
    const v = m.lessons.filter(l => l.type !== 'lab'), b = m.lessons.filter(l => l.type === 'lab');
    const mins = m.lessons.reduce((a, l) => a + l.minutes, 0), word = v.some(l => l.type === 'video') ? 'video' : 'lesson';
    m.meta = [v.length && `${v.length} ${word}${v.length > 1 ? 's' : ''}`, b.length && `${b.length} lab${b.length > 1 ? 's' : ''}`, dur(mins)].filter(Boolean).join(' · ');
    if (!m.steps) m.steps = [  // modules without a designed step plan: lessons first, then labs
      v.length && { label: 'Step 1 · Lessons', title: 'Read and learn', desc: 'Each lesson takes one idea from the module: how it works, the registers, then the code.', lessons: v.map(l => l.n) },
      b.length && { label: `Step ${v.length ? 2 : 1} · Practical`, title: 'Build it in the simulator', desc: 'Write the firmware, run it on the simulated board and pass the checks.', lessons: b.map(l => l.n) }].filter(Boolean);
  }
}
const dur = m => m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
COURSES.forEach(prep);
let courseBySlug = Object.fromEntries(COURSES.map(c => [c.slug, c]));
// what the browser needs to show progress on a course's pages
const courseData = c => ({ slug: c.slug, title: c.title, url: c.url, modules: c.modules.map(m => ({ n: m.n, title: m.title, url: m.url, free: m.free })),
  lessons: c.lessonsAll.map(L => ({ n: L.n, m: L.module.n, title: L.title, type: L.type, minutes: L.minutes, open: L.open, url: L.url, go: L.go })) });

// ---------- lesson rows (course page and module page) ----------
function lessonRow(c, L, first) {
  const top = first ? '' : ' border-top: 1px solid var(--vdce4e0);';
  const kind = L.type === 'lab' ? `Lab in the simulator · ${L.minutes} min` : L.type === 'article' ? `Lesson · ${L.minutes} min` : `Video lesson · ${L.minutes} min`;
  const head = `<span class="mono" style="width: 38px; flex: 0 0 38px; font-size: 13px; color: var(--v4b5b55)">${L.n}</span>
<span style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px"><span style="font-size: 15px; font-weight: 600; color: var(--v${L.open ? '0a4f3b' : '4b5b55'})">${esc(L.title)}</span><span style="font-size: 13px; color: var(--v4b5b55)">${kind}</span></span>`;
  if (!L.open) return `<a href="${L.url}" style="display: flex; align-items: center; gap: 14px; padding: 13px 10px;${top} text-decoration: none">
${head}
<span title="Locked" style="width: 30px; height: 30px; flex: 0 0 30px; display: inline-flex; align-items: center; justify-content: center; color: var(--v4b5b55)">${I.lock(16, 1.5)}</span>
</a>`;
  const todo = `<span data-st="todo" style="width: 30px; height: 30px; flex: 0 0 30px; display: inline-flex; align-items: center; justify-content: center; color: var(--v0e6b4f)">${L.type === 'lab' ? I.chip : L.type === 'article' ? I.file : I.playC}</span>`;
  return `<a href="${L.go}" data-ls="${L.n}" style="display: flex; align-items: center; gap: 14px; padding: 13px 10px;${top} text-decoration: none">
${head}
${L.preview ? freeChip('Free preview') : ''}<span data-st="next" hidden style="display: contents">${freeChip('Up next')}<span title="Up next" style="width: 30px; height: 30px; flex: 0 0 30px; border-radius: 50%; background: var(--v0e6b4f); color: var(--vffffff); display: inline-flex; align-items: center; justify-content: center">${I.play}</span></span><span data-st="done" hidden title="Done" style="width: 30px; height: 30px; flex: 0 0 30px; border-radius: 50%; background: var(--v0e6b4f); color: var(--vffffff); display: inline-flex; align-items: center; justify-content: center">${I.check(14, 2.4)}</span>${todo}
</a>`;
}

// an open/close card: module on the course page, step on the module page
function accCard(id, { num, label, title, chips, desc, meta, barHtml, rows, foot, open, mod }) {
  return `<div class="card">
<span class="dcir" aria-hidden="true"></span><span class="dtri" aria-hidden="true"></span>
<button type="button" data-acc="${id}" aria-expanded="${open}" style="position: relative; z-index: 1; width: 100%; display: flex; align-items: center; gap: 18px; padding: 22px 22px; background: transparent; border: 0; text-align: left; cursor: pointer; color: var(--v10201a)">
<span class="mono" style="width: 48px; height: 48px; flex: 0 0 48px; border-radius: 12px; background: var(--ve3f1eb); color: var(--v0e6b4f); display: inline-flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 600">${num}</span>
<span style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px">
<span${mod ? ` data-mchip="${mod}"` : ''} style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px">${label ? `<span style="font-size: 13px; font-weight: 700; color: var(--v0e6b4f); width: 100%">${label}</span>` : ''}<span style="font-size: 18px; font-weight: 700; color: var(--v0a4f3b)">${esc(title)}</span>${chips}</span>
<span style="font-size: 14px; line-height: 1.5; color: var(--v4b5b55)">${esc(desc)}</span>
<span style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px"><span class="meta">${meta}</span>${barHtml ? `<span style="width: 170px">${barHtml}</span>` : ''}</span>
</span>

<span data-closed="${id}" style="display: contents"${open ? ' hidden' : ''}><span style="width: 42px; height: 42px; flex: 0 0 42px; border-radius: 50%; background: var(--ve3f1eb); color: var(--v0e6b4f); display: inline-flex; align-items: center; justify-content: center">${I.right}</span></span>
<span data-open="${id}" style="display: contents"${open ? '' : ' hidden'}><span style="width: 42px; height: 42px; flex: 0 0 42px; border-radius: 50%; background: var(--v0e6b4f); color: var(--vffffff); display: inline-flex; align-items: center; justify-content: center">${I.down}</span></span>
</button>
<div data-open="${id}" style="display: contents"${open ? '' : ' hidden'}><div class="accp" style="position: relative; z-index: 1; margin: 0 22px 0 88px; padding: 4px 0 22px; border-top: 1px solid var(--vdce4e0)">
${rows}${foot || ''}
</div></div>
</div>`;
}
const unlockBtn = (c, small) => `<a href="#" data-soon="Payments are not set up yet." class="btn" style="${small ? 'height: 38px; ' : ''}border: 1px solid var(--vc98a5c); color: var(--v8a4a1c); background: var(--vffffff)">${I.lock(small ? 14 : 15, 1.6)}${esc(c.unlock || 'Unlock all modules')}</a>`;
const sideCard = (h3, inner) => `<div class="card" style="padding: 22px 24px 26px; display: flex; flex-direction: column; gap: 12px">
<span class="dtri" aria-hidden="true" style="width: 64px; height: 56px"></span>
<h3 style="margin: 0; font-size: 17px; color: var(--v0a4f3b); position: relative">${h3}</h3>
<div style="position: relative; display: flex; flex-direction: column; gap: 10px">${inner}</div>
</div>`;
const progressCard = (label, scope, total, nowHtml, contAttrs) => `<div class="card stick" style="padding: 22px 24px 24px; display: flex; flex-direction: column; gap: 14px">
<span class="dtri" aria-hidden="true" style="width: 64px; height: 56px"></span>
<span class="kick" style="font-size: 11.5px; position: relative">${label}</span>
<span style="display: flex; align-items: baseline; gap: 10px; position: relative"><b class="hd" data-pct="${scope}" style="font-size: 40px; color: var(--v0a4f3b)">0%</b><span data-count="${scope}" data-fmt="{d} of {t} lessons" style="font-size: 14px; color: var(--v4b5b55)">0 of ${total} lessons</span></span>
<span style="height: 8px; border-radius: 4px; background: var(--veef3f0); position: relative"><span data-fillpct="${scope}" style="display: block; width: 0%; height: 8px; border-radius: 4px; background: var(--v0e6b4f)"></span></span>
<span style="font-size: 14px; color: var(--v33453e); position: relative">${nowHtml}</span>
<a href="#" ${contAttrs} class="btn" style="background: var(--v0e6b4f); color: var(--vffffff); position: relative"><span data-label>Start</span>${I.arrow()}</a>
</div>`;

// ---------- Courses page ----------
function coursesPage() {
  const cards = COURSES.map(c => {
    const started = c.modules.length > 0;
    const paid = c.price === 'Paid';
    const chip = paid ? paidChip('Paid') : freeChip(c.price);
    return `<div data-cat="${c.cat}" data-search="${esc((c.title + ' ' + c.card + ' ' + c.board).toLowerCase())}" style="display: contents">
<article data-card="${c.slug}" style="background: var(--vffffff); border: 1px solid var(--vdce4e0); border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; color: var(--v10201a)">
<a href="${c.url}" aria-label="Open the ${esc(c.title)} course" style="display: block; aspect-ratio: 16 / 7; overflow: hidden; border-bottom: 1px solid var(--vdce4e0)"><img src="/assets/img/${c.cover}" alt="" style="display: block; width: 100%; height: 100%; object-fit: cover"></a>
<div style="padding: 18px 20px 20px; display: flex; flex-direction: column; gap: 10px; flex: 1">
<span style="display: flex; flex-wrap: wrap; gap: 6px">${chip}<span class="tag">${esc(c.level)}</span><span class="tag">${esc(c.board)}</span></span>
<a href="${c.url}" style="font-size: 18px; line-height: 1.35; font-weight: 700; color: var(--v10201a); text-decoration: none">${esc(c.title)}</a>
<span style="color: var(--v4b5b55); font-size: 14px; line-height: 1.55">${esc(c.card)}</span>
${started ? bar('course:' + c.slug, c.lessons, '{d} of {t} done', 'display: none') : ''}
<span style="display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: auto; padding-top: 6px"><span style="font-size: 13.5px; color: var(--v33453e)">${c.lessons} lessons · ${c.labs} labs</span><a class="btn" href="${c.url}"${started ? ` data-cardbtn="${c.slug}"` : ''} style="height: 38px; ${paid ? 'border: 1px solid var(--vc98a5c); color: var(--v8a4a1c); background: var(--vffffff)' : 'background: var(--v0e6b4f); color: var(--vffffff)'}">${paid ? 'Enroll' : 'Start free'}</a></span>
</div>
</article>
</div>`;
  }).join('\n\n');
  const tabs = DATA.tabs.map((t, i) => `<button type="button" class="seg pf-tab" data-cat="${t.cat}" aria-pressed="${i === 0}">${esc(t.label)}</button>`).join('\n');
  const labs = DATA.shortLabs.map((l, i) => `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 14px 18px${i ? '; border-top: 1px solid var(--veef3f0)' : ''}"><span class="tag" style="width: 70px; justify-content: center">${esc(l.tag)}</span><b style="flex: 1 1 260px; font-weight: 500">${esc(l.title)}</b><span style="color: var(--v4b5b55); font-size: 14px; width: 130px">${esc(l.board)}</span><a href="/simulator/?problem=${l.problem}" style="font-weight: 600; font-size: 14px">Open lab →</a></div>`).join('\n');
  const body = `${siteHeader('courses', 'learn')}

<section style="background: var(--vffffff); border-bottom: 1px solid var(--vdce4e0)">
<div class="pf-pad" style="max-width: 1312px; margin: 0 auto; padding: 44px 32px 32px; display: flex; flex-wrap: wrap; align-items: flex-end; gap: 24px">
<div style="flex: 1 1 560px; display: flex; flex-direction: column; gap: 10px">
<h1 class="hd" style="font-size: 40px; letter-spacing: -.8px">Courses</h1>
<p style="margin: 0; color: var(--v4b5b55); font-size: 17px; line-height: 1.6; max-width: 720px">Microcontroller courses, embedded C, electronics and serial protocols. Every course comes with labs you run in the simulator. Start with the free ones.</p>
</div>
<div style="flex: 0 1 380px; display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 14px; border: 1px solid var(--vc5d3cc); border-radius: 10px; background: var(--vf6f8f7)"><svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke-width="1.5" aria-hidden="true" style="stroke: var(--v4b5b55)"><circle cx="7" cy="7" r="4.2"></circle><path d="M10.2 10.2l3.6 3.6"></path></svg><label for="cs" style="position: absolute; left: -9999px">Search courses</label><input id="cs" data-search-input type="search" placeholder="Search: GPIO, volatile, pull-up, I²C…" style="flex: 1; min-width: 0; border: 0; background: transparent; outline: none; font-size: 15px"></div>
</div>
</section>

<main class="pf-pad" style="max-width: 1312px; margin: 0 auto; padding: 32px 32px 56px; display: flex; flex-direction: column; gap: 40px">
<section aria-labelledby="cl" data-banner hidden style="display: flex; flex-wrap: wrap; align-items: center; gap: 24px; padding: 22px 24px; border-radius: 14px; background: var(--invbg); color: var(--invtx)">
<div style="width: 192px; flex: 0 0 192px; aspect-ratio: 16 / 7; border-radius: 10px; overflow: hidden"><img data-b="img" src="/assets/img/course-lpc1768.png" alt="" style="display: block; width: 100%; height: 100%; object-fit: cover"></div>
<div style="flex: 1 1 420px; display: flex; flex-direction: column; gap: 8px">
<span id="cl" style="color: var(--v9fd8b9); font-size: 13.5px; font-weight: 600">Continue learning</span>
<b data-b="title" style="font-family: Archivo, sans-serif; font-size: 21px; font-weight: 700"></b>
<span data-b="next" style="color: var(--vc8d8d0); font-size: 14.5px"></span>
<div style="display: flex; align-items: center; gap: 12px; max-width: 460px; margin-top: 4px"><div style="flex: 1; height: 6px; border-radius: 3px; background: var(--v2b3e36)"><div data-b="fill" style="width: 0%; height: 6px; border-radius: 3px; background: var(--v4fd39a)"></div></div><span data-b="count" style="font-size: 13px; color: var(--vc8d8d0)"></span></div>
</div>
<a class="btn" data-b="go" href="#" style="background: var(--vffffff); color: var(--v10201a)">Continue course${I.arrow()}</a>
</section>

<section aria-labelledby="ac" style="display: flex; flex-direction: column; gap: 16px">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px"><h2 id="ac" class="hd" style="font-size: 24px">All courses</h2><span style="color: var(--v4b5b55); font-size: 14px"><span class="pf-count">${COURSES.length} courses</span></span></div>
<div role="group" aria-label="Course type" style="display: flex; flex-wrap: wrap; gap: 2px; padding: 3px; border-radius: 9px; background: var(--veef3f0); align-self: flex-start; max-width: 100%; box-sizing: border-box">
${tabs}
</div>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 20px">

${cards}
</div>
<p data-noresults hidden style="margin: 0; color: var(--v4b5b55); font-size: 15px">No course matches that search.</p>
</section>

<section aria-labelledby="ft" style="display: flex; flex-direction: column; gap: 16px">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px"><h2 id="ft" class="hd" style="font-size: 24px">Short labs, no course needed</h2><span style="color: var(--v4b5b55); font-size: 14px">One topic, one lab, about 15 minutes, free</span></div>
<div style="background: var(--vffffff); border: 1px solid var(--vdce4e0); border-radius: 14px; overflow: hidden">
${labs}
</div>
</section>
</main>

${FOOTER}`;
  page('courses/index.html', { title: 'Courses · PinForge', css: ['courses'], bg: 'var(--vf6f8f7)', body: wrap(body),
    desc: 'Microcontroller courses with labs you run in the PinForge simulator.', data: { courses: COURSES.filter(c => c.modules.length).map(courseData) } });
}
const wrap = body => `<div class="pf-page" style="width: 100%; min-height: 100vh; background: var(--vf6f8f7); color: var(--v10201a); font-family: Inter, system-ui, sans-serif">\n${body}\n</div>`;

// ---------- a course page ----------
function crumb(items) {
  return `<nav class="crumb" aria-label="Breadcrumb">${items.map((it, i) => i < items.length - 1 ? `<a href="${it[1]}">${esc(it[0])}</a><span aria-hidden="true">›</span>` : `<span aria-current="page" style="color: var(--v10201a)">${esc(it[0])}</span>`).join('')}</nav>`;
}
function coursePage(c) {
  const labs = c.lessonsAll.filter(l => l.type === 'lab').length;
  const stats = c.modules.length ? [`${c.modules.length} modules`, `${c.lessonsAll.length} lessons`, `${labs} labs`, c.hours, c.freeNote] : [`${c.lessons} lessons`, `${c.labs} labs`];
  const header = `<section style="background: var(--vffffff); border-bottom: 1px solid var(--vdce4e0)">
<div class="pf-pad" style="max-width: 1312px; margin: 0 auto; padding: 22px 32px 36px; display: flex; flex-direction: column; gap: 22px">
${crumb([['Courses', '/courses/'], [c.title]])}
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 32px">
<div style="flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 14px">
<span style="display: flex; flex-wrap: wrap; gap: 6px">${c.price === 'Paid' ? paidChip('Paid') : freeChip(c.priceTag || c.price)}<span class="tag">${esc(c.level)}</span><span class="tag">${esc(c.board)}</span></span>
<h1 class="hd" style="font-size: 38px; letter-spacing: -.8px; line-height: 1.15">${esc(c.title)}</h1>
<p style="margin: 0; color: var(--v4b5b55); font-size: 17px; line-height: 1.6; max-width: 720px">${esc(c.intro || c.card)}</p>
<span style="display: flex; flex-wrap: wrap; gap: 8px 22px; font-size: 14px; color: var(--v33453e)">${stats.filter(Boolean).map(s => `<span>${esc(s)}</span>`).join('')}</span>
${c.modules.length ? bar('course', c.lessonsAll.length, '{d} of {t} lessons done', 'max-width: 520px') : ''}
<span style="display: flex; flex-wrap: wrap; gap: 12px; margin-top: 4px">${c.modules.length ? btnPri('#', 'Start lesson 1.1', ' data-cont="course"') : ''}${c.modules.some(m => !m.free) ? unlockBtn(c) : ''}</span>
</div>
<div style="flex: 1 1 340px; aspect-ratio: 16 / 7; border-radius: 14px; overflow: hidden"><img src="/assets/img/${c.cover}" alt="" style="display: block; width: 100%; height: 100%; object-fit: cover"></div>
</div>
</div>
</section>`;
  let main;
  if (!c.modules.length) {
    main = `<main class="pf-pad" style="max-width: 1312px; margin: 0 auto; padding: 48px 32px 64px; display: flex; flex-direction: column; gap: 18px">
${kick('Course curriculum')}
<div class="card" style="padding: 28px 30px; display: flex; flex-direction: column; gap: 10px; max-width: 760px"><span class="dtri" aria-hidden="true"></span><h2 class="hd" style="font-size: 26px; color: var(--v0a4f3b); position: relative">The lessons are being written.</h2><p style="margin: 0; font-size: 16px; line-height: 1.6; color: var(--v4b5b55); position: relative">This course will have ${c.lessons} lessons and ${c.labs} labs. Until it opens, the free LPC1768 course and the short labs run in the simulator today.</p><span style="display: flex; flex-wrap: wrap; gap: 12px; margin-top: 6px; position: relative"><a href="/courses/lpc1768/" class="btn" style="background: var(--v0e6b4f); color: var(--vffffff)">LPC1768 from the registers up${I.arrow()}</a><a href="/courses/" class="btn" style="border: 1px solid var(--v0e6b4f); color: var(--v0e6b4f); background: var(--vffffff)">All courses</a></span></div>
</main>`;
  } else {
    let mods = '';
    for (const p of c.parts) {
      mods += `<span class="meta" style="color: var(--v0a4f3b); padding: 10px 4px 0">${esc(p.title)}</span>\n`;
      for (const m of p.modules) {
        const rows = m.lessons.map((L, i) => lessonRow(c, L, i === 0)).join('\n');
        const foot = `<div style="display: flex; flex-wrap: wrap; gap: 10px; padding-top: 14px"><a href="${m.url}" class="btn" style="height: 38px; border: 1px solid var(--v0e6b4f); color: var(--v0e6b4f); background: var(--vffffff)">Open module page${I.arrow(15)}</a>${m.free ? '' : unlockBtn(c, true)}</div>`;
        const openCount = m.lessons.filter(l => l.open).length;
        mods += accCard('m' + m.n, { num: String(m.n).padStart(2, '0'), title: `Module ${m.n} · ${m.title}`, mod: m.n,
          chips: (m.free ? freeChip('Free') : paidChip('Paid')) + (m.free ? doneChip + progChip : ''), desc: m.desc, meta: m.meta,
          barHtml: m.free ? bar('mod:' + m.n, openCount, '{d} of {t}') : '', rows, foot, open: m.n === 1 }) + '\n';
      }
    }
    const side = `<aside style="flex: 1 1 300px; max-width: 400px; min-width: 0; display: flex; flex-direction: column; gap: 16px">
${c.outcomes ? sideCard('What you will be able to do', c.outcomes.map(o => `<span style="display: flex; gap: 10px; align-items: flex-start; font-size: 14px; line-height: 1.5; color: var(--v33453e)"><span style="color: var(--v0e6b4f); margin-top: 2px">${I.check(15, 2)}</span><span>${esc(o)}</span></span>`).join('')) : ''}
${c.before ? sideCard('Before you start', `<span style="font-size: 14px; line-height: 1.55; color: var(--v33453e)">${esc(c.before.text)}</span>` + c.before.links.map(l => `<a href="${courseBySlug[l.course] ? courseBySlug[l.course].url : '/courses/'}" style="display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 14px; font-weight: 600">${esc(l.title)}${I.chev}</a>`).join('')) : ''}
${c.boardCard ? sideCard('The board', `<span style="height: 96px; border-radius: 10px; background: var(--veef3f0); display: flex; align-items: center; justify-content: center"><img src="/assets/img/${c.boardCard.img}" alt="${esc(c.boardCard.alt)}" style="max-height: 84px; max-width: 80%"></span>` + c.boardCard.rows.map((r, i) => `<span style="display: flex; justify-content: space-between; gap: 12px; padding: 5px 0;${i ? ' border-top: 1px solid var(--veef3f0);' : ''} font-size: 14px"><span style="color: var(--v4b5b55)">${esc(r[0])}</span><span style="text-align: right">${esc(r[1])}</span></span>`).join('')) : ''}
${progressCard('Your progress', 'course', c.lessonsAll.length, '<span data-now>Start with Module 1</span>', 'data-cont="course"')}
</aside>`;
    main = `<main class="pf-pad" style="max-width: 1312px; margin: 0 auto; padding: 48px 32px 64px; display: flex; flex-wrap: wrap; align-items: stretch; gap: 32px">
<div style="flex: 999 1 640px; min-width: 0; display: flex; flex-direction: column; gap: 14px">
<div style="display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px">
<div style="display: flex; flex-direction: column; gap: 12px; max-width: 680px">
${kick('Course curriculum')}
<h2 class="hd" style="font-size: 36px; letter-spacing: -.8px; line-height: 1.15; color: var(--v0a4f3b)">${esc(c.curriculum.title)}</h2>
<p style="margin: 0; font-size: 16px; line-height: 1.6; color: var(--v4b5b55)">${esc(c.curriculum.intro)}</p>
</div>
<button type="button" data-acc-all class="btn" style="height: 38px; border: 1px solid var(--vb9dccb); background: var(--vffffff); color: var(--v0a4f3b); cursor: pointer">Expand all</button>
</div>
<div style="height: 10px"></div>
${mods}</div>
${side}
</main>`;
  }
  page(`courses/${c.slug}/index.html`, { title: `${c.title} · PinForge`, css: ['courses'], bg: 'var(--vf6f8f7)', desc: c.intro || c.card,
    body: wrap(`${siteHeader('courses', 'learn')}\n${header}\n\n${main}\n\n${FOOTER}`), data: c.modules.length ? { course: courseData(c), page: 'course' } : null });
}

// ---------- a module page ----------
function modulePage(c, m) {
  const i = c.modules.indexOf(m), prev = c.modules[i - 1], next = c.modules[i + 1];
  const openCount = m.lessons.filter(l => l.open).length;
  const short = x => x.title.split(':')[0];
  const nav = (x, dir) => x ? `<a href="${x.url}" style="display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid var(--vdce4e0); border-radius: 12px; text-decoration: none; color: var(--v10201a)">${dir < 0 ? `<span style="color: var(--v4b5b55)">${I.back}</span>` : ''}<span style="display: flex; flex-direction: column; gap: 2px; flex: 1"><span style="font-size: 12.5px; color: var(--v4b5b55)">${dir < 0 ? 'Previous' : 'Next'}${x.free ? `<span data-mdone="${x.n}" hidden> · done</span>` : ' · paid'}</span><b style="font-size: 14.5px">Module ${x.n}: ${esc(short(x))}</b></span>${x.free ? `<span data-mdone="${x.n}" hidden style="color: var(--v0e6b4f)">${I.check(16, 2.2)}</span>` : `<span style="color: var(--v8a4a1c)">${I.lock(16, 1.5)}</span>`}${dir > 0 ? `<span style="color: var(--v4b5b55)">${I.arrow()}</span>` : ''}</a>` : '';
  const header = `<section style="background: var(--vffffff); border-bottom: 1px solid var(--vdce4e0)">
<div class="pf-pad" style="max-width: 1312px; margin: 0 auto; padding: 22px 32px 34px; display: flex; flex-direction: column; gap: 22px">
${crumb([['Courses', '/courses/'], [c.title, c.url], [`Module ${m.n}: ${m.title}`]])}
<div style="display: flex; flex-wrap: wrap; align-items: flex-end; gap: 24px 32px">
<div style="flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 14px">
<span data-mchip="${m.n}" style="display: flex; flex-wrap: wrap; gap: 6px"><span class="tag">Module ${m.n} of ${c.modules.length}</span>${m.free ? freeChip('Free') + doneChip + progChip : paidChip('Paid')}</span>
<h1 class="hd" style="font-size: 40px; letter-spacing: -.8px">${esc(m.title)}</h1>
<p style="margin: 0; color: var(--v4b5b55); font-size: 17px; line-height: 1.6; max-width: 720px">${esc(m.intro || m.desc)}</p>
<span style="display: flex; flex-wrap: wrap; gap: 8px 22px; font-size: 14px; color: var(--v33453e)">${m.meta.split(' · ').map(s => `<span>${s}</span>`).join('')}</span>
${m.free ? bar('mod:' + m.n, openCount, '{d} of {t} done', 'max-width: 520px') : ''}
<span style="display: flex; flex-wrap: wrap; gap: 12px; margin-top: 4px">${m.free ? btnPri('#', 'Start ' + m.lessons[0].n, ` data-cont="mod:${m.n}" data-short`) : unlockBtn(c)}${m.reference ? `<a href="${m.reference.href}" class="btn" style="border: 1px solid var(--v0e6b4f); color: var(--v0e6b4f); background: var(--vffffff)">${esc(m.reference.title)}</a>` : ''}</span>
</div>
<div style="flex: 1 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 8px">
${nav(prev, -1)}
${nav(next, 1)}
</div>
</div>
</div>
</section>`;
  const byN = Object.fromEntries(m.lessons.map(l => [l.n, l]));
  const steps = m.steps.map((s, k) => {
    const ls = s.lessons.map(n => byN[n]).filter(Boolean);
    const v = ls.filter(l => l.type === 'video').length, b = ls.length - v;
    const meta = [v && `${v} video${v > 1 ? 's' : ''}`, b && `${b} lab${b > 1 ? 's' : ''}`, dur(ls.reduce((a, l) => a + l.minutes, 0))].filter(Boolean).join(' · ');
    return accCard('s' + (k + 1), { num: String(k + 1).padStart(2, '0'), label: s.label, title: s.title, chips: m.free ? doneChip + progChip : '', desc: s.desc, meta,
      mod: m.free ? 'ls:' + ls.map(l => l.n).join(',') : '',
      rows: ls.map((L, j) => lessonRow(c, L, j === 0)).join('\n'), open: k === 0 });
  }).join('\n');
  const side = `<aside style="flex: 1 1 300px; max-width: 400px; min-width: 0; display: flex; flex-direction: column; gap: 16px">
${m.registers ? sideCard('Registers you will use', `<span style="display: flex; flex-wrap: wrap; gap: 6px">${m.registers.map(r => `<span class="tag mono" style="font-size: 12.5px">${esc(r)}</span>`).join('')}</span>${m.registerMap ? `<a href="${m.registerMap.href}" style="font-size: 14px; font-weight: 600">${esc(m.registerMap.title)}</a>` : ''}`) : ''}
${m.downloads ? sideCard('Downloads', m.downloads.map(d => d.href ? `<a href="${d.href}" style="display: flex; align-items: center; gap: 10px; font-size: 14px; text-decoration: none; color: var(--v10201a)"><span style="color: var(--v4b5b55)">${I.file}</span><span style="flex: 1">${esc(d.title)}</span><span style="font-size: 12.5px; color: var(--v4b5b55)">${esc(d.kind)}</span></a>` : `<span style="display: flex; align-items: center; gap: 10px; font-size: 14px; color: var(--v4b5b55)"><span>${I.file}</span><span style="flex: 1">${esc(d.title)}</span><span style="font-size: 12.5px">${esc(d.kind)} · soon</span></span>`).join('')) : ''}
${sideCard('After this module', `${m.after ? `<span style="font-size: 14px; line-height: 1.55; color: var(--v33453e)">${esc(m.after)}</span>` : ''}${next ? `<a href="${next.url}" style="font-size: 14px; font-weight: 600">Next: Module ${next.n}. ${esc(short(next))} →</a>` : `<a href="${c.url}" style="font-size: 14px; font-weight: 600">Back to the course →</a>`}`)}
${m.free ? progressCard('Module progress', 'mod:' + m.n, openCount, `<span data-upnext="mod:${m.n}">Up next: ${m.lessons[0].n} ${esc(m.lessons[0].title)}</span>`, `data-cont="mod:${m.n}"`) : ''}
</aside>`;
  const main = `<main class="pf-pad" style="max-width: 1312px; margin: 0 auto; padding: 48px 32px 64px; display: flex; flex-wrap: wrap; align-items: stretch; gap: 32px">
<div style="flex: 999 1 640px; min-width: 0; display: flex; flex-direction: column; gap: 14px">
<div style="display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px">
<div style="display: flex; flex-direction: column; gap: 12px; max-width: 680px">
${kick('Module lessons')}
<h2 class="hd" style="font-size: 36px; letter-spacing: -.8px; line-height: 1.15; color: var(--v0a4f3b)">${esc(m.lessonsTitle || `Learn ${m.title}, step by step.`)}</h2>
<p style="margin: 0; font-size: 16px; line-height: 1.6; color: var(--v4b5b55)">${esc(m.lessonsIntro || 'Open a step to see its videos and labs. Finish the steps in order for the best results.')}</p>
</div>
<button type="button" data-acc-all class="btn" style="height: 38px; border: 1px solid var(--vb9dccb); background: var(--vffffff); color: var(--v0a4f3b); cursor: pointer">Expand all</button>
</div>
<div style="height: 10px"></div>
${steps}
</div>
${side}
</main>`;
  page(`courses/${c.slug}/${m.slug}/index.html`, { title: `Module ${m.n}: ${m.title} · ${c.title} · PinForge`, css: ['courses'], bg: 'var(--vf6f8f7)', desc: m.desc,
    body: wrap(`${siteHeader('courses', 'learn')}\n${header}\n\n${main}\n\n${FOOTER}`), data: { course: courseData(c), page: 'module', module: m.n } });
}

// ---------- a lesson page ----------
// the follow-along box under a lesson: opens the module's example in the simulator
const followBox = L => `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 14px 18px; padding: 18px 20px; border-radius: 12px; background: var(--ve3f1eb); border-left: 4px solid var(--v0e6b4f)">
<span style="color: var(--v0e6b4f); align-self: flex-start; margin-top: 2px"><svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6.2"></circle><path d="M6.6 5.6v4.8L10.4 8z"></path></svg></span>
<span style="flex: 1 1 320px; display: flex; flex-direction: column; gap: 4px"><b style="font-size: 16px; color: var(--v0a4f3b)">Follow along</b><span style="font-size: 14px; line-height: 1.55; color: var(--v33453e)">${esc(L.followAlong.text)}</span></span>
<a href="/simulator/?example=${L.followAlong.example}" class="btn" style="background: var(--v0e6b4f); color: var(--vffffff)">Open in simulator</a>
</div>`;
// a video added in the admin: the name of a protected video (media/<name>/, tools/pack-video.js) plays in the protected player
// (site/video-player.js: signed-in students only, no download); YouTube links play in the page; any other link opens in a new tab
const isPfv = v => /^[a-z0-9][a-z0-9-]{0,40}$/.test(String(v || ''));
const PFV_JS = '<script src="/assets/hls.light.min.js" defer></script>\n<script src="/assets/video-player.js" defer></script>';
function videoEmbed(url, L) {
  if (isPfv(url)) return `<div class="pfv" data-pfv="${url}" aria-label="${esc(L.title)}: video"></div>`;
  const m = String(url).match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return `<div class="vbox" style="position: relative; border-radius: 16px; overflow: hidden; background: var(--invbg); aspect-ratio: 16 / 9"><iframe src="https://www.youtube-nocookie.com/embed/${m[1]}" title="${esc(L.title)}: video" style="position: absolute; inset: 0; width: 100%; height: 100%; border: 0" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`;
  const v = MD.safeUrl(url); return v ? `<a class="btn" href="${esc(v)}" rel="noopener" target="_blank" style="align-self: flex-start; background: var(--v0e6b4f); color: var(--vffffff)">Watch the video${I.arrow()}</a>` : '';
}
function lessonPage(c, m, L) {
  const byN = Object.fromEntries(m.lessons.map(l => [l.n, l]));
  const sideSteps = m.steps.map(s => `<div style="display: flex; flex-direction: column; gap: 2px"><span style="font-size: 12.5px; font-weight: 700; color: var(--v0a4f3b); padding: 0 12px 6px">${esc(s.label)}</span>${s.lessons.map(n => byN[n]).filter(Boolean).map(x => x === L
    ? `<a href="${x.url}" aria-current="page" style="display: flex; align-items: center; gap: 12px; padding: 11px 12px; border-radius: 10px; background: var(--v0e6b4f); color: var(--vffffff); text-decoration: none; font-size: 14px; font-weight: 600"><span class="mono" style="width: 26px; font-size: 12.5px; opacity: .8">${x.n}</span><span style="flex: 1; min-width: 0">${esc(x.title)}</span><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"></path></svg></a>`
    : `<a href="${x.go}" data-sls="${x.n}" style="display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; color: var(--v33453e); text-decoration: none; font-size: 14px"><span class="mono" style="width: 26px; font-size: 12.5px; color: var(--v4b5b55)">${x.n}</span><span style="flex: 1; min-width: 0">${esc(x.title)}</span>${x.open ? `<span data-st="done" hidden style="color: var(--v0e6b4f)">${I.check(15, 2.2)}</span>` : `<span style="color: var(--v4b5b55)">${I.lock(14, 1.5)}</span>`}</a>`).join('')}</div>`).join('\n');
  const openCount = m.lessons.filter(l => l.open).length;
  const side = `<aside class="lside" style="flex: 1 1 280px; max-width: 330px; background: var(--ve3f1eb)">
<div class="lsin" style="box-sizing: border-box; padding: 26px 18px 32px; display: flex; flex-direction: column; gap: 20px">
<a href="${m.url}" style="display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; color: var(--v0a4f3b); text-decoration: none; padding: 0 12px"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M13 8H3M7 4L3 8l4 4"></path></svg>Back to module</a>
<div style="display: flex; flex-direction: column; gap: 6px; padding: 0 12px"><span class="kick" style="font-size: 11.5px">${esc(c.short || c.board.replace('NXP ', ''))} · Module ${m.n}</span><a href="${m.url}" class="hd" style="font-size: 26px; color: var(--v0a4f3b); text-decoration: none">${esc(m.title)}</a></div>
${sideSteps}
${m.free ? `<div style="background: var(--vffffff); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; border: 1px solid var(--vb9dccb)"><span style="display: flex; justify-content: space-between; gap: 8px; font-size: 13px"><b style="color: var(--v0a4f3b)">Module progress</b><span data-count="mod:${m.n}" data-fmt="{d} of {t} lessons" style="color: var(--v4b5b55)">0 of ${openCount} lessons</span></span><span style="height: 6px; border-radius: 3px; background: var(--veef3f0)"><span data-fillpct="mod:${m.n}" style="display: block; width: 0%; height: 6px; border-radius: 3px; background: var(--v0e6b4f)"></span></span></div>` : ''}
</div>
</aside>`;
  const kind = L.type === 'lab' ? `Lab in the simulator · ${L.minutes} min` : L.type === 'article' ? `Lesson · ${L.minutes} min` : `Video lesson · ${L.minutes} min`;
  const art = ARTICLES[L.id], artHtml = art ? `<article class="md">\n${art.html}</article>` : '';
  const all = c.lessonsAll, idx = all.indexOf(L), nextL = all[idx + 1];
  const pv = !!(L.open && art && isPfv(art.video));   // a protected video on this page: its styles and the player's scripts come with it
  let media, follow = '', notes;
  if (!L.open) {
    media = `<div class="card" style="padding: 28px 30px; display: flex; flex-direction: column; gap: 12px"><span class="dtri" aria-hidden="true"></span><span style="display: flex; align-items: center; gap: 10px; color: var(--v8a4a1c); position: relative">${I.lock(20, 1.6)}<b style="font-size: 18px">This lesson is in a paid module</b></span><p style="margin: 0; font-size: 15.5px; line-height: 1.6; color: var(--v33453e); position: relative">Modules 1 and 2 are free. Unlock the course to watch this lesson and run its lab.</p><span style="display: flex; flex-wrap: wrap; gap: 12px; position: relative">${unlockBtn(c)}<a href="${c.url}" class="btn" style="border: 1px solid var(--v0e6b4f); color: var(--v0e6b4f); background: var(--vffffff)">See the free modules</a></span></div>`;
    notes = '';
  } else if (L.type === 'article') {
    media = art && art.video ? videoEmbed(art.video, L) : '';
    if (L.followAlong) follow = followBox(L);
    notes = artHtml || `<p style="margin: 0; font-size: 16px; line-height: 1.7; color: var(--v4b5b55)">This lesson is being written.</p>`;
  } else if (L.type === 'lab') {
    media = `<div style="position: relative; border-radius: 16px; overflow: hidden; background: var(--invbg); color: var(--invtx); padding: 34px 40px; display: flex; flex-direction: column; gap: 14px">
<span class="mono" style="font-size: 14px; color: var(--v9fd8b9)">Lab · ${esc(c.board)}</span>
<span style="font-family: Archivo, sans-serif; font-size: 28px; font-weight: 700; line-height: 1.2">${esc(L.title.replace(/^(Lab|Module test): /, '').replace(/^./, ch => ch.toUpperCase()))}</span>
<span style="font-size: 15px; line-height: 1.6; color: var(--vc8d8d0); max-width: 640px">${L.problem ? 'The lab opens in the simulator with its circuit wired and the problem on the left. Write the firmware, press Check my work and pass every check.' : art ? 'Read the steps below, then build it in the simulator and make it work.' : 'This lab is being written. Until it opens, try the examples for this module in the simulator.'}</span>
<span style="display: flex; flex-wrap: wrap; gap: 12px; margin-top: 6px">${L.problem ? `<a href="/simulator/?problem=${L.problem}" class="btn" style="background: var(--vffffff); color: var(--v10201a)">Open the lab${I.arrow()}</a>` : `<a href="/simulator/new/" class="btn" style="background: var(--vffffff); color: var(--v10201a)">Open the simulator${I.arrow()}</a>`}</span>
</div>`;
    notes = artHtml;
  } else {
    const frame = L.videoFrame || `<div class="vf" style="position: absolute; inset: 0; padding: 30px 40px 72px; display: flex; flex-direction: column; justify-content: center; gap: 16px">
<span class="mono" style="font-size: 14px; color: var(--v9fd8b9)">${esc(c.board)} · Module ${m.n} · ${L.n}</span>
<span class="vt" style="font-family: Archivo, sans-serif; font-size: 30px; font-weight: 700; line-height: 1.2">${esc(L.title)}</span>
</div>`;
    media = art && art.video ? videoEmbed(art.video, L) : `<div class="vbox" style="position: relative; border-radius: 16px; overflow: hidden; background: var(--invbg); color: var(--invtx)">
${frame}
<div style="position: absolute; left: 0; right: 0; bottom: 0; height: 54px; display: flex; align-items: center; gap: 10px; padding: 0 16px; background: rgba(0,0,0,.5); color: #ffffff; font-size: 13.5px"><svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6.2"></circle><path d="M6.6 5.6v4.8L10.4 8z"></path></svg><span>Video coming soon</span><span class="mono" style="margin-left: auto; opacity: .8">${L.minutes} min</span></div>
</div>`;
    if (L.followAlong) follow = followBox(L);
    notes = artHtml || `<div style="display: flex; flex-direction: column; gap: 16px; padding-top: 10px">
${kick('Lesson notes')}
${L.notesHtml || `<p style="margin: 0; font-size: 16px; line-height: 1.7; color: var(--v4b5b55)">The notes for this lesson are being written.</p>`}
</div>`;
  }
  const nextLink = nextL ? `<a href="${nextL.open || nextL.type !== 'lab' ? nextL.go : nextL.url}" style="display: inline-flex; align-items: center; gap: 18px; padding: 10px 22px; border-radius: 12px; background: var(--v0e6b4f); color: var(--vffffff); text-decoration: none"><span style="display: flex; flex-direction: column; gap: 2px"><span style="font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; opacity: .85">Next lesson</span><b style="font-size: 15px">${nextL.n} ${esc(nextL.title)}</b></span>${I.arrow(18)}</a>` : '';
  const main = `<main class="lmain" style="flex: 999 1 600px; min-width: 0; box-sizing: border-box; padding: 34px 56px 64px; display: flex; flex-direction: column; gap: 22px">
<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px"><nav class="crumb" aria-label="Breadcrumb"><a href="${c.url}">${esc(c.title)}</a><span aria-hidden="true">›</span><a href="${m.url}">Module ${m.n} · ${esc(m.title)}</a><span aria-hidden="true">›</span><span aria-current="page" style="color: var(--v10201a); font-weight: 600">${esc(L.title)}</span></nav>${L.open ? `<button type="button" data-markdone="${L.n}" aria-pressed="false" style="display: inline-flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 600; border: 0; background: transparent; color: var(--v0e6b4f); cursor: pointer; padding: 6px 0">${I.check(15, 2)}<span data-label>Mark as done</span></button>` : ''}</div>
<div style="display: flex; flex-direction: column; gap: 14px">
${kick(kind)}
<h1 class="hd" style="font-size: 46px; letter-spacing: -1px; line-height: 1.08; color: var(--v0a4f3b)">${esc(L.title)}</h1>
${L.intro ? `<p style="margin: 0; font-size: 17px; line-height: 1.6; color: var(--v4b5b55); max-width: 720px">${esc(L.intro)}</p>` : ''}
</div>
${media}
${follow}
${notes}
<div style="height: 1px; background: var(--vb9dccb); margin-top: 8px"></div>
<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px">
<a href="${m.url}" style="display: inline-flex; align-items: center; gap: 10px; height: 54px; padding: 0 22px; border-radius: 12px; background: var(--ve3f1eb); color: var(--v0a4f3b); font-weight: 600; font-size: 14.5px; text-decoration: none">${I.back}Module overview</a>
${nextLink}
</div>
</main>`;
  page(`courses/${c.slug}/${m.slug}/${lessonSlug(L.n)}/index.html`, { title: `${L.n} ${L.title} · ${c.title} · PinForge`, css: pv ? ['courses', 'video'] : ['courses'], bg: 'var(--vf6f8f7)', desc: L.intro || m.desc,
    body: wrap(`${siteHeader('courses', 'learn')}\n<div style="display: flex; flex-direction: row-reverse; flex-wrap: wrap; align-items: stretch">\n${main}\n${side}\n</div>\n\n${FOOTER}`) + (pv ? '\n' + PFV_JS : ''), data: { course: courseData(c), page: 'lesson', module: m.n, lesson: L.n } });
}

// ---------- fixed pages ----------
// Home "Start with a course": the first three courses of courses.json, with their cover images, each linked to its course page
function homeCourseCards() {
  return COURSES.slice(0, 3).map(c => {
    const paid = /paid/i.test(c.price);
    return `<a href="${c.url}" class="card" data-home-course="${c.slug}"><div class="th" style="aspect-ratio: 16 / 7; overflow: hidden"><img src="/assets/img/${c.cover}" alt="" style="display: block; width: 100%; height: 100%; object-fit: cover"></div>` +
      `<div style="padding: 18px 20px 20px; display: flex; flex-direction: column; gap: 8px"><span style="display: flex; flex-wrap: wrap; gap: 6px"><span class="bf" style="${paid ? 'background: var(--vf7ebe1); color: var(--v8a4a1c)' : 'background: var(--ve3f1eb); color: var(--v0a4f3b)'}">${esc(c.price)}</span><span class="tag">${esc(c.level)}</span><span class="tag">${esc(c.board)}</span></span>` +
      `<b style="font-size: 18px; line-height: 1.35">${esc(c.title)}</b><span style="color: var(--v4b5b55); font-size: 14px">${c.lessons} lessons · ${c.labs} labs</span></div></a>`;
  }).join('\n');
}
function staticPage(name, out) {
  const src = read('pages/' + name + '.html').replace('{{homeCourses}}', () => homeCourseCards()).replace('{{examples}}', () => exampleCards()).replace('{{partnames}}', () => `<script type="application/json" id="pf-partnames">${JSON.stringify(partNames()).replace(/</g, '\\u003c')}</script>`).replace(/\{\{header:(\w*):(\w+)\}\}/, (m, a, v) => siteHeader(a, v)).replace('{{footer}}', () => FOOTER);
  const meta = k => (src.match(new RegExp(`<!-- ${k}: (.*?) -->`)) || [])[1];
  const body = src.replace(/<!--.*?-->\n/g, '');
  page(out, { title: meta('title'), css: meta('css').split(',').map(x => x.trim()), bg: meta('bg'), body, data: null, desc: meta('desc') });
}
// the simulator's own example list (src/ui/examples-data.js): id, title, board, circuit
function examplesIndex() {
  const src = fs.readFileSync(path.join(ROOT, 'src/ui/examples-data.js'), 'utf8');
  const vm = require('vm'), ctx = {}; vm.createContext(ctx);
  vm.runInContext(src.replace(/^const EXS=/, 'EXS='), ctx);
  return ctx.EXS.map(e => ({ id: e.id, title: e.title, board: e.board || 'bluepill', circuit: e.circuit }));
}
// part names by type, read from the parts catalog (src/ui/model.js) and the parts registered with regSensor (src/parts/*.js)
function partNames() {
  const m = {}, add = (t, n) => { if (!m[t]) m[t] = n; };
  const model = fs.readFileSync(path.join(ROOT, 'src/ui/model.js'), 'utf8');
  for (const x of model.matchAll(/\['([a-z0-9_]+)',\s*'([^']+)',\s*'[^']*'/g)) add(x[1], x[2]);
  for (const f of fs.readdirSync(path.join(ROOT, 'src/parts'))) {
    const t = fs.readFileSync(path.join(ROOT, 'src/parts', f), 'utf8');
    for (const x of t.matchAll(/regSensor\('([a-z0-9_]+)',\{name:'([^']+)'/g)) add(x[1], x[2]);
    for (const x of t.matchAll(/CAT\.push\(\['([a-z0-9_]+)','([^']+)'/g)) add(x[1], x[2]);
  }
  return m;
}
// the Examples section of the Community page: one card per example, filtered by board and by the search box (site.js)
// the Examples list shows EX_PAGE cards, then a Show more button adds EX_PAGE at a time (site.js; the user, 17 Dec 2026: the list keeps growing)
const EX_PAGE = 25;
function exampleCards() {
  const names = partNames(), B = { bluepill: 'Blue Pill', lpc1768: 'LPC1768', nucleo: 'NUCLEO-F411RE' };
  const fl = id => EXFLAGS[id] || {};
  const list = examplesIndex().filter(e => e.id !== 'blank' && !fl(e.id).hidden).sort((a, b) => (fl(b.id).featured ? 1 : 0) - (fl(a.id).featured ? 1 : 0));
  const cards = list.map((e, i) => {
    const parts = [...new Set(((e.circuit || {}).parts || []).map(q => names[q.type] || q.type))];
    const split = e.title.match(/^(.*?):\s(.*)$/), head = split ? split[1] : e.title, sub = split ? split[2] : '';
    // its circuit, drawn by the simulator (tools/build-thumbs.js), like the project cards' pictures
    const pic = fs.existsSync(path.join(SITE, 'img', 'example-' + e.id + '.webp')) ? `<div class="th"><img src="/assets/img/example-${esc(e.id)}.webp" alt="Circuit of the ${esc(head)} example" loading="lazy" style="max-height: 160px; max-width: 92%"></div>` : '';
    return `<article class="card" data-ex="${esc(e.id)}" data-exboard="${e.board}" data-exq="${esc((e.title + ' ' + parts.join(' ') + ' ' + B[e.board]).toLowerCase())}"${i >= EX_PAGE ? ' hidden' : ''}>${pic}<div style="padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 9px; flex: 1; box-sizing: border-box">`
      + `<span style="display: flex; flex-wrap: wrap; gap: 6px"><span class="tag" style="background: ${e.board === 'lpc1768' ? 'var(--ve3f1eb); color: var(--v0a4f3b)' : e.board === 'nucleo' ? 'var(--kss); color: var(--ks)' : 'var(--ve8eefc); color: var(--v1e3a8a)'}">${B[e.board]}</span>${fl(e.id).featured ? '<span class="tag" style="background: var(--vfdf1dc); color: var(--v7a4a00)">Featured</span>' : ''}</span>`
      + `<b style="font-size: 16.5px; line-height: 1.35">${esc(head)}</b>` + (sub ? `<span style="color: var(--v4b5b55); font-size: 14px; line-height: 1.5">${esc(sub)}</span>` : '')
      + (parts.length ? `<span style="display: flex; flex-wrap: wrap; gap: 6px">${parts.map(n => `<span class="tag">${esc(n)}</span>`).join('')}</span>` : '')
      + `<span style="flex: 1"></span><a class="btn" href="/simulator/?example=${encodeURIComponent(e.id)}" style="align-self: flex-start; height: 36px; background: var(--v0e6b4f); color: var(--vffffff)"><svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" style="fill: var(--vffffff)"><path d="M4 2.5v11l9-5.5z"/></svg>Open in simulator</a></div></article>`;
  }).join('\n');
  const n = b => list.filter(e => !b || e.board === b).length;
  return `<section id="examples" style="display: flex; flex-direction: column; gap: 18px; scroll-margin-top: 80px">`
    + `<div style="display: flex; flex-wrap: wrap; align-items: flex-end; gap: 16px"><div style="flex: 1 1 420px; display: flex; flex-direction: column; gap: 6px"><h2 style="margin: 0; font-family: Archivo, sans-serif; font-size: 28px; letter-spacing: -.4px">Examples</h2>`
    + `<p style="margin: 0; color: var(--v4b5b55); line-height: 1.6">Ready-to-run projects with the circuit already wired. Open one in the simulator, press Run, then change it and make it yours.</p></div>`
    + `<span role="group" aria-label="Board" style="display: flex; flex-wrap: wrap; gap: 8px">${[['', 'All boards'], ['bluepill', 'Blue Pill'], ['lpc1768', 'LPC1768'], ['nucleo', 'NUCLEO-F411RE']].map(([b, l], i) => `<button type="button" class="tag" data-exf="${b}" aria-pressed="${i ? 'false' : 'true'}" style="border: 0; cursor: pointer; height: 30px; padding: 0 12px; font: inherit; font-size: 13px${i ? '' : '; background: var(--invbg); color: var(--invtx)'}">${l} (${n(b)})</button>`).join('')}</span></div>`
    + `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr)); gap: 18px">\n${cards}\n</div>`
    + `<div style="display: flex; justify-content: center"><button type="button" class="btn" data-exmore${list.length > EX_PAGE ? '' : ' hidden'} style="height: 42px; padding: 0 22px; background: var(--vffffff); color: var(--v10201a); border: 1px solid var(--vc5d3cc); cursor: pointer; font: inherit; font-weight: 600">Show more (${Math.max(0, list.length - EX_PAGE)} more)</button></div>`
    + `<p data-exnone hidden style="margin: 0; color: var(--v4b5b55)">No example matches your search.</p></section>`;
}

// ---------- the data the pages are made from: courses.json and the published articles in content/, or what the admin hands over ----------
const articleHtml = sections => SEC.SECTIONS.filter(x => (sections[x.key] || '').trim()).map(x => `<h2 id="${x.key}">${esc(x.title)}</h2>\n${MD.render(sections[x.key])}`).join('\n');
const CIRCUIT = require('../admin/circuit.js');
const codeOf = sections => { const m = String((sections || {}).code || '').match(/```\s*(?:c|h)?\s*\n([\s\S]*?)```/); return m ? m[1] : ''; };
// what the website needs of a published lesson: its page HTML, its video, and what "Open in simulator" loads (/lessons/<id>.json)
const articleData = (sections, o = {}) => ({ html: articleHtml(sections), video: o.video || '', code: codeOf(sections), circuit: o.circuit || '', baud: +o.baud || 0 });
function repoArticles() {   // content/<course>/<lesson>.md files whose front matter says "status: published"
  const dir = path.join(ROOT, 'content'), out = {};
  if (!fs.existsSync(dir)) return out;
  for (const c of fs.readdirSync(dir)) {
    const d = path.join(dir, c); if (!fs.statSync(d).isDirectory()) continue;
    for (const f of fs.readdirSync(d)) if (f.endsWith('.md')) {
      const { meta, body } = SEC.parseFile(fs.readFileSync(path.join(d, f), 'utf8'));
      if (meta.status === 'published' && meta.id) out[meta.id] = articleData(SEC.sortArticle(body).sections, meta);
    }
  }
  return out;
}
function setData({ data, articles, exflags, out } = {}) {
  DATA = JSON.parse(JSON.stringify(data || JSON.parse(read('courses.json'))));
  COURSES = DATA.courses; COURSES.forEach(prep); courseBySlug = Object.fromEntries(COURSES.map(c => [c.slug, c]));
  ARTICLES = articles || repoArticles(); EXFLAGS = exflags || {}; if (out) PUB = out; written = [];
}
// the whole website into `out`, from the admin's data (server: admin/live-site.js)
function renderSite(opts) { setData(opts); return build(); }

// the account styles (site/css/account.css), with the theme colours scoped to the account pieces: the simulator page, which has its
// own stylesheet, shows the sign-in card and the account button in the website's colours too
function accountCss() {
  const t = read('theme.css'), block = re => (t.match(re) || [])[1] || '';
  const light = block(/:root,html\[data-pf-theme="light"\]\{([^}]*)\}/), dark = block(/html\[data-pf-theme="dark"\]\{([^}]*)\}/);
  const parts = ['#pf-gate', '.pf-me', '.pf-me-menu'];
  return `${parts.join(',')}{${light}}\n${parts.map(x => 'html[data-pf-theme="dark"] ' + x).join(',')}{${dark}}\n` + fluid(read('css/account.css'));
}

// ---------- build ----------
function build() {
  staticPage('home', 'index.html');
  staticPage('community', 'community/index.html');
  staticPage('new', 'simulator/new/index.html');
  staticPage('debugger', 'debugger/index.html');   // the debugger is in the simulator now: this page only sends people there
  staticPage('signin', 'signin/index.html');
  staticPage('privacy', 'privacy/index.html');
  staticPage('about', 'about/index.html');
  staticPage('contact', 'contact/index.html');
  staticPage('video-demo', 'videos/demo/index.html');   // the protected video player (site/video-player.js, admin/video.js)
  coursesPage();
  require('./practice-site.js')({ page, siteHeader, wrap, esc, FOOTER });
  require('./reference-site.js')({ page, siteHeader, esc, FOOTER, partNames, examplesIndex });
  for (const c of COURSES) {
    coursePage(c);
    for (const m of c.modules) { modulePage(c, m); for (const L of m.lessons) lessonPage(c, m, L); }
  }
  // shared files
  const A = path.join(PUB, 'assets'); fs.mkdirSync(path.join(A, 'img'), { recursive: true });
  fs.writeFileSync(path.join(A, 'site.css'), read('theme.css') + '\n' + read('base.css'));
  fs.writeFileSync(path.join(A, 'site.js'), read('site.js'));
  fs.writeFileSync(path.join(A, 'practice.js'), read('practice.js')); written.push('assets/practice.js');
  fs.writeFileSync(path.join(A, 'video-player.js'), read('video-player.js')); written.push('assets/video-player.js');
  fs.writeFileSync(path.join(A, 'reference.js'), read('reference.js')); written.push('assets/reference.js');
  for (const f of fs.readdirSync(path.join(SITE, 'vendor'))) { fs.copyFileSync(path.join(SITE, 'vendor', f), path.join(A, f)); written.push('assets/' + f); }
  fs.writeFileSync(path.join(A, 'account.js'), read('account.js')); fs.writeFileSync(path.join(A, 'account.css'), accountCss()); written.push('assets/account.js', 'assets/account.css');
  for (const f of fs.readdirSync(path.join(SITE, 'img'))) fs.copyFileSync(path.join(SITE, 'img', f), path.join(A, 'img', f));
  written.push('assets/site.css', 'assets/site.js');
  // the admin pages (one page app; its data comes from /admin/api, behind a sign-in)
  const AD = path.join(SITE, 'admin');
  if (fs.existsSync(AD)) { fs.mkdirSync(path.join(PUB, 'admin'), { recursive: true }); for (const f of fs.readdirSync(AD)) { fs.copyFileSync(path.join(AD, f), path.join(PUB, 'admin', f)); written.push('admin/' + f); } }
  // what each published lesson's "Open in simulator" button loads: its circuit and its code (src/ui/site-link.js, ?lesson=<id>)
  for (const c of COURSES) for (const L of c.lessonsAll) {
    const a = ARTICLES[L.id]; if (!a || !a.code || !L.open) continue;   // paid lessons stay locked: their code is not published either
    const board = c.slug.startsWith('stm32') ? 'bluepill' : 'lpc1768';
    let circuit = null; try { circuit = a.circuit ? CIRCUIT.parse(a.circuit, board) : null; } catch (e) { console.error(`lesson ${L.id}: circuit: ${e.message}`); }
    fs.mkdirSync(path.join(PUB, 'lessons'), { recursive: true });
    fs.writeFileSync(path.join(PUB, 'lessons', L.id + '.json'), JSON.stringify({ id: L.id, n: L.n, title: L.title, board, circuit, code: a.code, baud: a.baud || 0 }));
    written.push('lessons/' + L.id + '.json');
  }
  // lab solutions: the simulator shows one after every check of that lab passes
  const SOL = path.join(ROOT, 'src', 'problems'), so = path.join(PUB, 'solutions'); fs.mkdirSync(so, { recursive: true });
  for (const f of fs.readdirSync(SOL)) if (f.endsWith('.c')) { fs.copyFileSync(path.join(SOL, f), path.join(so, f)); written.push('solutions/' + f); }
  // for search engines: every page worth listing, and what to leave alone
  const pages = written.filter(f => f.endsWith('index.html') && !NOINDEX.test(f)).map(f => SITE_URL + '/' + f.replace(/index\.html$/, ''));
  pages.push(SITE_URL + '/simulator/');
  fs.writeFileSync(path.join(PUB, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    [...new Set(pages)].sort().map(u => `<url><loc>${esc(u)}</loc></url>`).join('\n') + '\n</urlset>\n');
  fs.writeFileSync(path.join(PUB, 'robots.txt'), `User-agent: *\nDisallow: /admin/\nDisallow: /api/\nDisallow: /solutions/\nDisallow: /lessons/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
  written.push('sitemap.xml', 'robots.txt');
  return written;
}
if (require.main === module) { setData({}); const w = build(); console.log('site: ' + w.length + ' files written to ' + path.relative(ROOT, PUB) + '/'); }
module.exports = { build, renderSite, setData, articleHtml, articleData, codeOf, examplesIndex, partNames, repoArticles, get DATA() { return DATA; }, get COURSES() { return COURSES; } };
