// The website in real Chrome: theme switch, open/close lists, course tabs and search, saved progress, the New project dialog,
// and no sideways scrolling on a phone. Not part of run-all.sh: it needs Chrome and playwright-core.
// Run:  npm i --no-save playwright-core && node tests/browser/b_site.js   (CHROME=/path/to/chrome if it is not /usr/bin/google-chrome)
const { chromium } = require('playwright-core'); const path = require('path'), cp = require('child_process'), http = require('http');
const root = path.resolve(__dirname, '../..'), PORT = 3800 + Math.floor(Math.random() * 400), U = p => `http://127.0.0.1:${PORT}${p}`;
let pass = 0, fail = 0; const ck = (n, c, d) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, d === undefined ? '' : JSON.stringify(d)); } };
(async () => {
  const srv = cp.spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), PF_OPEN_COMPILE: '1', PF_ADMIN: 'off' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await new Promise((r, j) => http.get({ port: PORT, path: '/api/health' }, x => { x.resume(); x.on('end', r); }).on('error', j)); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const errs = []; const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    const theme = () => pg.evaluate(() => document.documentElement.getAttribute('data-pf-theme'));
    const vis = s => pg.$$eval(s, xs => xs.filter(x => x.offsetParent !== null || getComputedStyle(x).display === 'contents' && !x.closest('[hidden]')).length);

    // theme: follows the system first, the toggle wins and is remembered on the next page
    await pg.goto(U('/')); ck('theme: light system setting -> light page', await theme() === 'light');
    await pg.click('[data-pf-toggle]'); ck('theme: toggle switches to dark', await theme() === 'dark');
    ck('theme: page background follows the theme', await pg.evaluate(() => getComputedStyle(document.body).backgroundColor) !== 'rgb(255, 255, 255)');
    await pg.goto(U('/courses/')); ck('theme: dark is remembered on the next page', await theme() === 'dark');
    ck('theme: the toggle says what it will do', /light/.test(await pg.getAttribute('[data-pf-toggle]', 'aria-label')));
    await pg.click('[data-pf-toggle]'); ck('theme: toggle back to light', await theme() === 'light');
    // a page viewer (like the claude.ai preview) that writes its own data-theme on every page must not undo the choice
    {
      const vctx = await b.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' }); await vctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
      await vctx.addInitScript(() => { const set = () => document.documentElement && document.documentElement.setAttribute('data-theme', 'light'); set(); document.addEventListener('DOMContentLoaded', set); });
      const vp = await vctx.newPage(); await vp.goto(U('/')); await vp.click('[data-pf-toggle]');
      await vp.goto(U('/courses/lpc1768/')); const t1 = await vp.evaluate(() => [document.documentElement.getAttribute('data-pf-theme'), getComputedStyle(document.body).backgroundColor]);
      await vp.goto(U('/simulator/')); const t2 = await vp.evaluate(() => [document.documentElement.getAttribute('data-pf-theme'), getComputedStyle(document.body).backgroundColor]);
      ck('theme: switched once on Home, still dark on a course page and in the simulator while a viewer sets data-theme="light"', t1[0] === 'dark' && t1[1] !== 'rgb(255, 255, 255)' && t2[0] === 'dark' && t2[1] === 'rgb(9, 9, 11)', { t1, t2 });
      await vctx.close();
    }

    // courses list: tabs and search
    const cards = () => pg.$$eval('[data-card]', xs => xs.filter(x => !x.hidden && x.offsetParent !== null).map(x => x.getAttribute('data-card')));
    ck('courses: 6 course cards', (await cards()).length === 6, await cards());
    await pg.click('.pf-tab[data-cat="lpc"]'); ck('courses: LPC1768 tab shows the LPC1768 course and hides the Blue Pill and Electronics ones', (await cards()).includes('lpc1768') && !(await cards()).includes('stm32-blue-pill') && !(await cards()).includes('electronics'), await cards());
    await pg.click('.pf-tab[data-cat="all"]'); ck('courses: All tab shows all 6 again', (await cards()).length === 6);
    await pg.fill('[data-search-input]', 'oled'); ck('courses: search "oled" finds the Projects course', JSON.stringify(await cards()) === '["projects"]', await cards());
    await pg.fill('[data-search-input]', 'zzzz'); ck('courses: a search with no match shows the "no results" line', (await cards()).length === 0 && await pg.$eval('[data-noresults]', x => !x.hidden));
    await pg.fill('[data-search-input]', '');
    ck('courses: no Continue banner before any lesson is done', await pg.$eval('[data-banner]', x => x.hidden));

    // Home: the course cards show the course images and open the courses
    await pg.goto(U('/'));
    const hc = await pg.$$eval('[data-home-course]', xs => xs.map(a => ({ slug: a.dataset.homeCourse, href: a.getAttribute('href'), img: a.querySelector('img').getAttribute('src'), ok: a.querySelector('img').naturalWidth > 0 })));
    ck('home: 3 course cards with their course images, each linked to its course', hc.length === 3 && hc.every(c => c.href === '/courses/' + c.slug + '/' && c.img === '/assets/img/course-' + c.slug + '.png' && c.ok), hc);
    await pg.goto(U('/courses/'));
    // course page: the first module (0) open, others closed, Expand all
    await pg.goto(U('/courses/lpc1768/'));
    const openIds = () => pg.$$eval('[data-acc]', xs => xs.filter(x => x.getAttribute('aria-expanded') === 'true').map(x => x.getAttribute('data-acc')));
    ck('course: only module 0 is open at first', JSON.stringify(await openIds()) === '["m0"]', await openIds());
    ck('course: progress reads 0 of 106', (await pg.textContent('[data-bar="course"] [data-text]')).trim() === '0 of 106 lessons done', await pg.textContent('[data-bar="course"] [data-text]'));
    await pg.click('[data-acc="m2"]'); ck('course: clicking module 2 opens it', (await openIds()).includes('m2'));
    ck('course: module 2 lists 6 lessons', await pg.$$eval('[data-open="m2"] [data-ls]', xs => xs.filter(x => x.offsetParent !== null).length) === 6);
    await pg.click('[data-acc-all]'); ck('course: Expand all opens all 15 modules', (await openIds()).length === 15, (await openIds()).length);
    ck('course: the button now says Collapse all', /Collapse/.test(await pg.textContent('[data-acc-all]')));
    await pg.click('[data-acc-all]'); ck('course: Collapse all closes them', (await openIds()).length === 0);
    await pg.click('a[data-soon]'); await pg.waitForTimeout(100);
    ck('course: Unlock shows "Payments are not set up yet."', /Payments are not set up yet/.test(await pg.textContent('#pf-toast')));

    // lesson: Mark as done -> course and module pages count it
    await pg.goto(U('/courses/lpc1768/gpio-outputs/1-1/'));
    await pg.click('[data-markdone]'); ck('lesson: Mark as done turns on', await pg.getAttribute('[data-markdone]', 'aria-pressed') === 'true');
    ck('lesson: the sidebar module count updates', /1 of 6/.test(await pg.textContent('[data-count="mod:1"]')));
    await pg.goto(U('/courses/lpc1768/'));
    ck('course: 1 of 106 after one lesson', (await pg.textContent('[data-bar="course"] [data-text]')).trim() === '1 of 106 lessons done');
    ck('course: the main button now says Continue lesson 0.1 (the first lesson not done yet)', /Continue lesson 0\.1/.test(await pg.textContent('[data-cont="course"]')), await pg.textContent('[data-cont="course"]'));
    ck('course: lesson 1.1 shows done, 0.1 shows up next', await pg.$eval('[data-ls="1.1"] [data-st="done"]', x => !x.hidden) && await pg.$eval('[data-ls="0.1"] [data-st="next"]', x => !x.hidden));
    await pg.goto(U('/courses/'));
    ck('courses: the Continue banner appears and names lesson 0.1', await pg.$eval('[data-banner]', x => !x.hidden) && /0\.1/.test(await pg.textContent('[data-b="next"]')));
    // finish module 1 -> module 2 opens on the course page and module 1 shows Done
    await pg.evaluate(() => localStorage.setItem('pf-progress', JSON.stringify({ lpc1768: ['0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '2.1', '2.2', '2.3'] })));
    await pg.goto(U('/courses/lpc1768/'));
    ck('course: with modules 0 and 1 and lessons 2.1-2.3 done, module 2 opens by itself', JSON.stringify(await openIds()) === '["m2"]', await openIds());
    ck('course: 17 of 106 and 16 %', (await pg.textContent('[data-bar="course"] [data-text]')).trim() === '17 of 106 lessons done' && (await pg.textContent('[data-pct="course"]')).trim() === '16%', [await pg.textContent('[data-bar="course"] [data-text]'), await pg.textContent('[data-pct="course"]')]);
    ck('course: module 1 shows Done, module 2 In progress', await pg.$eval('[data-mchip="1"] [data-v="done"]', x => !x.hidden) && await pg.$eval('[data-mchip="2"] [data-v="progress"]', x => !x.hidden));
    await pg.goto(U('/courses/lpc1768/inputs/'));
    ck('module: the step with lesson 2.4 (step 1, the lessons) opens by itself', JSON.stringify(await openIds()) === '["s1"]', await openIds());
    ck('module: step 1 shows In progress, step 2 (the practical) not Done yet', await pg.$eval('[data-mchip^="ls:2.1"] [data-v="progress"]', x => !x.hidden) && await pg.$eval('[data-mchip^="ls:2.5"] [data-v="done"]', x => x.hidden));
    ck('module: Previous card says module 1 is done', await pg.$eval('[data-mdone="1"]', x => !x.hidden));
    ck('module: Continue 2.4 goes to lesson 2.4', /2\.4/.test(await pg.textContent('[data-cont="mod:2"]')) && /\/inputs\/2-4\/$/.test(await pg.getAttribute('[data-cont="mod:2"]', 'href')));
    await pg.goto(U('/courses/lpc1768/inputs/2-3/')); await pg.click('[data-markdone]');
    ck('lesson: Mark as done again turns it off', await pg.getAttribute('[data-markdone]', 'aria-pressed') === 'false');
    await pg.evaluate(() => localStorage.removeItem('pf-progress'));

    // New project dialog: board and name; every project starts blank (examples are on the Community page)
    await pg.goto(U('/simulator/new/'));
    ck('new: Blue Pill picked first, no example picker, a link to the examples in Community', await pg.getAttribute('[data-board="bluepill"]', 'aria-checked') === 'true' && !(await pg.$('[data-examples]')) && !(await pg.$('input[name="sf"]')) && !!(await pg.$('a[href="/community/#examples"]')));
    await pg.click('[data-board="lpc1768"]');
    await pg.fill('#pn', 'my blinky');
    await pg.click('[data-create]'); await pg.waitForURL(/simulator\/\?/);
    await pg.waitForURL(/simulator\/\?project=[a-z0-9]{10}$/, { timeout: 12000 }).catch(() => {});
    ck('new: Create opens the simulator with the new project, whose address becomes ?project=<id> (since 25 Dec 2026: projects are saved)', /\/simulator\/\?project=[a-z0-9]{10}$/.test(pg.url()), pg.url());
    await pg.waitForTimeout(700);
    const sim = await pg.evaluate(() => ({ board: BRD.id, ex: EXCUR, name: $('pname').textContent, theme: document.documentElement.getAttribute('data-pf-theme'), menu: !!document.getElementById('ex'), src: FW && FW.src }));
    ck('simulator: opens a blank LPC1768 project named "my blinky", in the theme picked on the website, with no examples menu', sim.board === 'lpc1768' && sim.ex === -1 && /your code here/.test(sim.src || '') && sim.name === 'my blinky' && sim.theme === 'light' && !sim.menu, sim);
    await pg.click('#thm'); await pg.goto(U('/courses/'));
    ck('simulator -> website: the theme switched in the simulator is kept on the website', await theme() === 'dark');
    await pg.click('[data-pf-toggle]');

    // Community: every example, filtered by board and search, opens in the simulator
    await pg.goto(U('/community/'));
    const shown = () => pg.$$eval('[data-ex]', xs => xs.filter(x => !x.hidden).map(x => x.getAttribute('data-ex')));
    // 25 examples first, then Show more adds 25 at a time (the counts come from the page, so new examples do not break this)
    const every = await pg.$$eval('[data-ex]', xs => xs.map(x => [x.getAttribute('data-ex'), x.getAttribute('data-exboard')])), N = every.length, NL = every.filter(x => x[1] === 'lpc1768').length;
    const moreTxt = () => pg.$eval('[data-exmore]', x => x.hidden ? null : x.textContent);
    ck(`community: ${N} examples (no blank); the first 25 show, with "Show more (${N - 25} more)" under them`, N > 50 && !every.some(x => x[0] === 'blank') && (await shown()).length === 25 && await moreTxt() === `Show more (${N - 25} more)`, { shown: (await shown()).length, more: await moreTxt() });
    let clicks = 0; while (await moreTxt() && clicks < 20) { await pg.click('[data-exmore]'); clicks++; }
    ck(`community: each Show more adds 25: ${Math.ceil((N - 25) / 25)} clicks show all ${N}, then the button goes`, (await shown()).length === N && clicks === Math.ceil((N - 25) / 25) && !(await moreTxt()), { shown: (await shown()).length, clicks });
    await pg.click('[data-exf="lpc1768"]');
    ck(`community: the LPC1768 button starts again at 25 of its ${NL} examples, only LPC ones`, (await shown()).length === Math.min(25, NL) && (await shown()).every(id => every.find(x => x[0] === id)[1] === 'lpc1768') && await pg.getAttribute('[data-exf="lpc1768"]', 'aria-pressed') === 'true' && (NL > 25 ? await moreTxt() === `Show more (${NL - 25} more)` : !(await moreTxt())), { shown: (await shown()).length, more: await moreTxt() });
    let lclicks = 0; while (await moreTxt() && lclicks < 20) { await pg.click('[data-exmore]'); lclicks++; }   // 25 more a click (52 LPC examples: two clicks)
    ck(`community: after Show more (${Math.ceil(Math.max(0, NL - 25) / 25)} clicks) all ${NL} LPC1768 examples show`, (await shown()).length === NL && lclicks === Math.ceil(Math.max(0, NL - 25) / 25) && (await shown()).includes('lpc_start'), { shown: (await shown()).length, lclicks });
    await pg.click('[data-exf=""]'); await pg.fill('#ps', 'relay');
    ck('community: searching "relay" finds the relay examples on both boards (the relay module, the solid-state relay of the energy monitor, the 4-channel relay of the furnace panel)', JSON.stringify((await shown()).sort()) === JSON.stringify(['energy_meter', 'furnace_panel', 'lpc_energy_meter', 'lpc_furnace_panel', 'lpc_relay', 'relay_module']), await shown());
    await pg.fill('#ps', 'no such part xyz');
    ck('community: no match says so', (await shown()).length === 0 && await pg.$eval('[data-exnone]', x => !x.hidden));
    await pg.fill('#ps', 'relay');
    await pg.click('[data-ex="lpc_relay"] a'); await pg.waitForURL(/simulator\/\?example=lpc_relay/); await pg.waitForTimeout(700);
    const ex = await pg.evaluate(() => ({ board: BRD.id, ex: EXS[EXCUR] && EXS[EXCUR].id, name: $('pname').textContent, parts: parts.map(p => p.type).sort().join(',') }));
    ck('community -> simulator: "Open in simulator" loads the LPC1768 relay example with its circuit, named after it', ex.board === 'lpc1768' && ex.ex === 'lpc_relay' && ex.name === 'LPC1768 relay module' && ex.parts === 'led,psu5,relay,res', ex);

    // Problem mode: the starter fails, the reference solution passes, the lesson is marked done, the solution opens, the code is kept
    await pg.evaluate(() => { localStorage.removeItem('pf-progress'); localStorage.removeItem('pf-solved'); localStorage.removeItem('pf-code:lpc1768-2-7'); });
    await pg.goto(U('/simulator/?problem=lpc1768-2-7')); await pg.waitForTimeout(800);
    ck('lab: the panel shows the lab and its 3 checks, on the LPC1768 with the LED on P1.18', await pg.textContent('#prob h1') === 'Blink the LED on P1.18' && await pg.$$eval('#plist li', x => x.length) === 3 && await pg.evaluate(() => BRD.id === 'lpc1768' && wires.some(w => w[1] === 'lpc1768:P1.18')));
    const waitChecked = () => pg.waitForFunction(() => /passed|failed/.test($('pstat').textContent), null, { timeout: 60000 });
    await pg.click('#pcheck'); await waitChecked();
    ck('lab: Check my work on the starter: "0 of 3 passed", each with a message', await pg.textContent('#pstat') === '0 of 3 passed' && await pg.$$eval('#plist li.no p', x => x.length) === 3, await pg.textContent('#pstat'));
    const sol = require('fs').readFileSync(path.join(root, 'src/problems/lpc1768-2-7.c'), 'utf8');
    await pg.evaluate(v => { $('code').value = v; $('code').dispatchEvent(new Event('input', { bubbles: true })); }, sol);
    await pg.click('#pcheck'); await waitChecked();
    ck('lab: with the reference solution: "3 of 3 passed"', await pg.textContent('#pstat') === '3 of 3 passed', await pg.textContent('#pstat'));
    ck('lab: lesson 1.3 is saved as done and the lab as solved', await pg.evaluate(() => JSON.parse(localStorage.getItem('pf-progress')).lpc1768.includes('1.3') && JSON.parse(localStorage.getItem('pf-solved')).includes('lpc1768-2-7')));
    await pg.click('[data-pt="sol"]'); await pg.waitForFunction(() => $('prob').querySelector('.psol'), null, { timeout: 5000 }).catch(() => {});
    ck('lab: the Solution tab now shows the reference solution', /FIOSET/.test(await pg.evaluate(() => ($('prob').querySelector('.psol') || {}).textContent || '')));
    await pg.reload(); await pg.waitForTimeout(800);
    ck('lab: after a reload the student\'s code is still there', await pg.evaluate(() => $('code').value.includes('delay_ms(250)')));
    await pg.goto(U('/courses/lpc1768/gpio-outputs/'));
    ck('lab -> course: the GPIO outputs module shows lesson 1.3 (its lab) as done', await pg.$eval('[data-ls="1.3"] [data-st="done"]', x => !x.hidden));
    await pg.goto(U('/simulator/?problem=nope')); await pg.waitForTimeout(500);
    ck('lab: an unknown lab id says so and keeps the normal simulator', /no lab called/.test(await pg.evaluate(() => ($('pfToast') || {}).textContent || '')) && !(await pg.$('#prob')));
    await pg.evaluate(() => { localStorage.removeItem('pf-progress'); localStorage.removeItem('pf-solved'); localStorage.removeItem('pf-code:lpc1768-2-7'); });
    ck('no script errors on any page', errs.length === 0, errs);
    await ctx.close();

    // any width, 320 to 1600 px: nothing scrolls sideways or sticks out, the header stays one line (all links, or the menu when they do not fit)
    const rs = await b.newContext({ viewport: { width: 1280, height: 800 } }); await rs.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const probs = [], modes = {};
    for (const p of ['/', '/courses/', '/courses/lpc1768/', '/courses/lpc1768/inputs/', '/courses/lpc1768/inputs/2-4/', '/courses/lpc1768/inputs/2-6/', '/courses/stm32-blue-pill/meet-the-blue-pill/0-6/', '/community/', '/reference/', '/practice/', '/signin/', '/simulator/new/']) {
      const x = await rs.newPage(); await x.goto(U(p));
      for (let w = 320; w <= 1600; w += 40) {
        await x.setViewportSize({ width: w, height: 800 }); await x.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const r = await x.evaluate(() => { const se = document.scrollingElement, cw = se.clientWidth, h = document.querySelector('[data-pf-header]'), o = {};
          if (se.scrollWidth > cw + 1) o.sideways = se.scrollWidth;
          if ([...document.querySelectorAll('.pf-body *')].some(e => { if (e.closest('[style*="overflow"], pre, .pf-tw, .dg-scroll, .pf-panel, [data-pf-nav]')) return false; const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && q.right > cw + 2 && getComputedStyle(e).position !== 'fixed'; })) o.sticksOut = true;
          if (h) { const n = h.querySelector('[data-pf-nav]'), c = h.classList.contains('pf-compact'); o.mode = c ? 'menu' : 'links';
            if (!c && n.scrollWidth > n.clientWidth + 1) o.navCut = true; if (h.scrollWidth > h.clientWidth + 1) o.headerOver = true; if (h.getBoundingClientRect().height > 80) o.headerTall = true; }
          return o; });
        const { mode, ...bad } = r; if (mode) (modes[p] = modes[p] || new Set()).add(mode);
        if (Object.keys(bad).length) probs.push(p + ' @' + w + ' ' + JSON.stringify(bad));
      }
      await x.close();
    }
    ck('any width 320-1600 px: no page scrolls sideways, nothing sticks out, the header stays on one line', probs.length === 0, probs.slice(0, 6));
    ck('the header shows all its links when they fit and a menu when they do not (on every page)', Object.values(modes).every(m => m.has('links') && m.has('menu')), Object.fromEntries(Object.entries(modes).map(([k, v]) => [k, [...v]])));
    { const x = await rs.newPage(); await x.setViewportSize({ width: 360, height: 700 }); await x.goto(U('/courses/lpc1768/'));
      await x.click('[data-pf-menu]'); const open = await x.evaluate(() => [document.querySelector('[data-pf-header]').classList.contains('pf-open'), document.querySelector('[data-pf-menu]').getAttribute('aria-expanded'), [...document.querySelectorAll('.pf-panel a')].filter(a => a.offsetParent).map(a => a.textContent)]);
      await x.keyboard.press('Escape'); const closed = await x.evaluate(() => !document.querySelector('[data-pf-header]').classList.contains('pf-open'));
      await x.click('[data-pf-menu]'); await x.click('.pf-panel a[href="/community/"]'); await x.waitForURL(/community/);
      ck('menu: opens with the links, Escape closes it, a link in it navigates', open[0] && open[1] === 'true' && open[2].join() === 'Courses,Simulator,Practice,Community,Reference,My learning' && closed, { open, closed });
      const order = await x.evaluate(() => 0); await x.goto(U('/courses/lpc1768/inputs/2-4/'));
      const first = await x.evaluate(() => { const m = document.querySelector('main.lmain').getBoundingClientRect(), s = document.querySelector('aside.lside').getBoundingClientRect(); return m.top < s.top; });
      await x.setViewportSize({ width: 1400, height: 800 }); await x.waitForTimeout(100);
      const side = await x.evaluate(() => { const m = document.querySelector('main.lmain').getBoundingClientRect(), s = document.querySelector('aside.lside').getBoundingClientRect(); return s.right <= m.left + 1 && Math.abs(s.top - m.top) < 2; });
      ck('lesson page: the lesson comes before its lesson list when they stack, the list sits on the left when both fit', first && side, { first, side });
      await x.close(); }
    { // big screens: page content grows instead of staying a fixed strip; the shared "Start free" button is styled on every page
      const x = await rs.newPage(); const wide = {};
      for (const w of [1366, 1920, 2560]) { await x.setViewportSize({ width: w, height: 1000 }); await x.goto(U('/community/'));
        wide[w] = await x.evaluate(() => Math.round(document.querySelector('h1').closest('div[style*="max-width"]').getBoundingClientRect().width)); }
      ck('big screens: the page width grows from a laptop to a 1920 and a 2560 screen', wide[1920] > wide[1366] + 200 && wide[2560] > wide[1920] + 50, wide);
      const bg = {}; for (const p of ['/', '/community/', '/reference/']) { await x.goto(U(p)); bg[p] = await x.evaluate(() => getComputedStyle(document.querySelector('[data-pf-header] .pf-start')).backgroundColor); }
      ck('header: "Start free" is a filled button on Home, Community and Reference', Object.values(bg).every(c => c && c !== 'rgba(0, 0, 0, 0)' && c === bg['/']), bg);
      await x.setViewportSize({ width: 1920, height: 1000 }); await x.goto(U('/reference/'));
      const ref = await x.evaluate(() => { const r = e => e.getBoundingClientRect(), m = r(document.querySelector('main')), a = r(document.querySelector('main article')); return { gapL: Math.round(a.left - m.left), gapR: Math.round(m.right - a.right) }; });
      ck('reference: on a wide screen the article sits in the middle of its column', Math.abs(ref.gapL - ref.gapR) < 4, ref);
      // the new-project dialog fits short laptop windows (1366x768 screens give about 657 px), keeping its buttons in view
      const pick = {}; for (const [w, h] of [[1366, 768], [1366, 657], [1280, 600], [390, 844], [844, 390]]) { await x.setViewportSize({ width: w, height: h }); await x.goto(U('/simulator/new/'));
        pick[w + 'x' + h] = await x.evaluate(() => { const d = document.querySelector('.pf-dlg'), dr = d.getBoundingClientRect(), btn = [...d.querySelectorAll('button,a')].find(e => /Create project/.test(e.textContent)), br = btn.getBoundingClientRect();
          const imgs = [...d.querySelectorAll('.im')].map(im => { const a = im.getBoundingClientRect(), i = im.querySelector('img'); if (!i) return true; const c = i.getBoundingClientRect(); return c.top >= a.top - 1 && c.bottom <= a.bottom + 1; });
          return { page: document.scrollingElement.scrollHeight - innerHeight, btn: br.top >= dr.top && br.bottom <= Math.min(dr.bottom, innerHeight) + 0.5, pics: imgs.every(Boolean), inner: d.scrollHeight - d.clientHeight }; }); }
      ck('new project: no page scroll at any size, "Create project" always in view, board pictures inside their boxes', Object.values(pick).every(v => v.page <= 0 && v.btn && v.pics) && pick['1366x768'].inner === 0, pick);
      await x.setViewportSize({ width: 1366, height: 657 }); await x.goto(U('/simulator/'));
      const sim = await x.evaluate(() => ({ page: document.scrollingElement.scrollHeight - innerHeight, dock: Math.round(document.querySelector('#dock').getBoundingClientRect().height) }));
      ck('simulator: a 1366x768 laptop window has no page scroll and the bottom panel takes under a quarter of it', sim.page <= 0 && sim.dock <= 657 * 0.25, sim);
      await x.close(); }
    await rs.close();
  } finally { await b.close(); srv.kill(); }
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed:', e.message); process.exit(1); });
