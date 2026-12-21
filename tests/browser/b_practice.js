// The Practice tab in real Chrome: the problem list (topics, search, filters, status, board links), the progress page from saved
// progress, phones (no sideways scrolling), and a practice problem in the simulator: the board switch, the pins, a solve that opens the
// result pop-up and is saved for the website. Not part of run-all.sh: it needs Chrome, playwright-core and the compile server's toolchain.
// Run:  npm i --no-save playwright-core && node tests/browser/b_practice.js   (CHROME=/path/to/chrome if it is not /usr/bin/google-chrome)
const { chromium } = require('playwright-core'); const path = require('path'), fs = require('fs'), cp = require('child_process'), http = require('http');
const root = path.resolve(__dirname, '../..'), PORT = 3800 + Math.floor(Math.random() * 400), U = p => `http://127.0.0.1:${PORT}${p}`;
let pass = 0, fail = 0; const ck = (n, c, d) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, d === undefined ? '' : JSON.stringify(d)); } };
const day = t => { const x = new Date(t); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
(async () => {
  const srv = cp.spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), RATE: '1000', PF_OPEN_COMPILE: '1', PF_ADMIN: 'off' }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { try { await new Promise((r, j) => http.get({ port: PORT, path: '/api/health' }, x => { x.resume(); x.on('end', r); }).on('error', j)); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'light' });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const errs = []; const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    const rows = () => pg.$$eval('.px-row', xs => xs.filter(x => !x.hidden).map(x => x.dataset.p));
    await pg.goto(U('/practice/'));
    await pg.evaluate(() => localStorage.clear()); await pg.reload();
    const all = await rows();
    ck('list: 73 problems, in order', all.length === 73 && all[0] === 'pr-blink' && all[19] === 'pr-process' && all[22] === 'pr-encoder' && all[23] === 'pr-c-popcount' && all[72] === 'pr-scheduler', all);
    ck('list: nothing solved yet, no status marks', await pg.$$eval('.px-st[data-s="solved"], .px-st[data-s="tried"]', xs => xs.length) === 0);
    ck('list: the header has Practice as the current page', await pg.$eval('a.nl[href="/practice/"]', a => a.getAttribute('aria-current')) === 'page');
    await pg.click('.px-topics button[data-topic="GPIO"]');
    ck('topic GPIO: 6 problems', (await rows()).length === 6, await rows());
    ck('topic GPIO: the button is pressed, All is not', await pg.getAttribute('.px-topics button[data-topic="GPIO"]', 'aria-pressed') === 'true' && await pg.getAttribute('.px-topics button[data-topic=""]', 'aria-pressed') === 'false');
    await pg.click('.px-topics button[data-topic=""]');
    await pg.fill('#pxq', 'servo'); ck('search "servo": 1 problem', JSON.stringify(await rows()) === '["pr-servo"]', await rows());
    await pg.fill('#pxq', 'zzzz'); ck('search with no match: the empty note shows', (await rows()).length === 0 && !(await pg.$eval('#pxnone', x => x.hidden)));
    ck('the count follows the filters', /Showing 0 of 73/.test(await pg.textContent('#pxcount')));
    await pg.fill('#pxq', '');
    await pg.selectOption('#pxd', 'Hard'); ck('difficulty Hard: 14 problems', (await rows()).length === 14);
    await pg.selectOption('#pxd', '');
    await pg.selectOption('#pxb', 'bluepill');
    const bp = await rows();
    ck('board Blue Pill: only problems that have a Blue Pill version', bp.length >= 10 && !bp.includes('pr-dac-sine') && !bp.includes('pr-dac-dma'), bp);
    ck('board Blue Pill: the links open the Blue Pill version', await pg.$eval('.px-row[data-p="pr-blink"]', a => a.getAttribute('href')) === '/simulator/?problem=pr-blink&board=bluepill');
    await pg.selectOption('#pxb', '');
    // saved progress shows up
    const today = day(Date.now()), yest = day(Date.now() - 864e5);
    const store = { solved: { 'pr-blink': { b: 'bluepill', at: yest, first: true, diff: 'Easy', topic: 'GPIO', boards: { bluepill: 1, lpc1768: 1 } }, 'pr-hello': { b: 'lpc1768', at: today, first: false, diff: 'Easy', topic: 'UART', boards: { lpc1768: 1 } } },
      days: { [yest]: 1, [today]: 2 }, tries: { 'pr-blink': 1, 'pr-hello': 2, 'pr-sonar': 1 }, log: [{ id: 'pr-hello', b: 'lpc1768', t: Date.now() }, { id: 'pr-blink', b: 'bluepill', t: Date.now() - 864e5 }], potd: {} };
    await pg.evaluate(s => { localStorage.setItem('pf-practice', JSON.stringify(s)); localStorage.setItem('pf-board', 'bluepill'); }, store); await pg.reload();
    const st = await pg.$$eval('.px-st', xs => xs.map(x => x.closest('.px-row').dataset.p + ':' + x.dataset.s).filter(x => !x.endsWith(':')));
    ck('status: 2 solved, 1 tried', JSON.stringify(st.sort()) === JSON.stringify(['pr-blink:solved', 'pr-hello:solved', 'pr-sonar:tried']), st);
    await pg.selectOption('#pxs', 'solved'); ck('status filter Solved: 2', (await rows()).length === 2);
    await pg.selectOption('#pxs', 'todo'); ck('status filter Not tried: 70', (await rows()).length === 70);
    await pg.selectOption('#pxs', '');
    ck('links use the board you used last (Blue Pill), or the only board a problem has', await pg.$eval('.px-row[data-p="pr-hello"]', a => a.getAttribute('href')) === '/simulator/?problem=pr-hello&board=bluepill' && await pg.$eval('.px-row[data-p="pr-dac-sine"]', a => a.getAttribute('href')) === '/simulator/?problem=pr-dac-sine&board=lpc1768');
    ck('calendar: this month, today marked, streak of 2 days', await pg.$$eval('#pxcal span.today', xs => xs.length) === 1 && /2 day streak/.test(await pg.textContent('#pxstreak')));
    ck('calendar: today is done', /Today is done/.test(await pg.textContent('#pxcalnote')));
    const potd = await pg.$eval('#pxpotdgo', a => a.getAttribute('href'));
    ck('problem of the day links to a problem', /^\/simulator\/\?problem=pr-[a-z-]+&board=(lpc1768|bluepill)$/.test(potd), potd);
    // progress page
    await pg.goto(U('/practice/progress/'));
    ck('progress: 2 solved of 73', (await pg.textContent('#pxsolved')).trim() === '2' && (await pg.textContent('[data-x="d-Easy"]')).trim() === '2/28');
    ck('progress: streak 2 and active days', (await pg.textContent('#pxst')).trim() === '2' && /^2 of 50$/.test((await pg.textContent('#pxact')).trim()));
    ck('progress: Blue Pill 1, LPC1768 2 (a problem counts for each board)', (await pg.textContent('[data-x="b-bluepill"]')).startsWith('1/') && (await pg.textContent('[data-x="b-lpc1768"]')).startsWith('2/'));
    ck('progress: 6 badges, none earned yet', await pg.$$eval('.px-badge', xs => xs.length) === 6 && await pg.$$eval('.px-badge.on', xs => xs.length) === 0);
    ck('progress: recent solves, newest first', JSON.stringify(await pg.$$eval('#pxrecent a span:first-child', xs => xs.map(x => x.textContent))) === JSON.stringify(['Hello over the serial port', 'Blink an LED']));
    ck('progress: the year grid has today in it', await pg.$$eval('#pxheat span[data-l]', xs => xs.length) === 2);
    // phones: no sideways scrolling; the side cards come before the list
    for (const w of [360, 390]) {
      const ph = await b.newContext({ viewport: { width: w, height: 800 }, colorScheme: 'dark' }); await ph.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
      const p2 = await ph.newPage(); p2.on('pageerror', e => errs.push(e.message));
      for (const u of ['/practice/', '/practice/progress/']) {
        await p2.goto(U(u)); await p2.evaluate(s => localStorage.setItem('pf-practice', JSON.stringify(s)), store); await p2.reload();
        const sw = await p2.evaluate(() => document.documentElement.scrollWidth);
        ck(`phone ${w} px ${u}: no sideways scrolling`, sw <= w, sw);
      }
      await p2.goto(U('/practice/'));
      ck(`phone ${w} px: the side cards come first, then the list`, await p2.evaluate(() => document.querySelector('.px-side').getBoundingClientRect().top < document.querySelector('.px-list').getBoundingClientRect().top));
      ck(`phone ${w} px: the week strip shows instead of the month`, await p2.evaluate(() => getComputedStyle(document.getElementById('pxweek')).display === 'flex' && getComputedStyle(document.getElementById('pxcal')).display === 'none'));
      await ph.close();
    }
    // a practice problem in the simulator
    await pg.goto(U('/simulator/?problem=pr-hello&board=bluepill')); await pg.waitForSelector('#prob');
    ck('simulator: the Blue Pill version opens', await pg.textContent('#prob h1') === 'Hello over the serial port' && /USART1/.test(await pg.textContent('#prob .ppins')));
    ck('simulator: the board switch marks Blue Pill', await pg.$eval('.pseg a[aria-current]', a => a.textContent) === 'Blue Pill');
    ck('simulator: the back link goes to Practice', await pg.$eval('.pback', a => a.getAttribute('href')) === '/practice/');
    await pg.click('.pseg a[data-board="lpc1768"]'); await pg.waitForSelector('#prob');
    ck('simulator: the board switch opens the LPC1768 version', /board=lpc1768/.test(pg.url()) && /UART0|TXD0/.test(await pg.textContent('#prob .ppins')));
    await pg.goto(U('/simulator/?problem=pr-dac-sine')); await pg.waitForSelector('#prob');
    ck('simulator: a one-board problem says why', /Only on LPC1768/.test(await pg.textContent('#prob')));
    // solve one: the pop-up, then the website knows
    await pg.evaluate(() => localStorage.removeItem('pf-practice'));
    await pg.goto(U('/simulator/?problem=pr-hello&board=bluepill')); await pg.waitForSelector('#prob');
    const code = fs.readFileSync(path.join(root, 'src/problems/pr-hello--bluepill.c'), 'utf8');
    await pg.evaluate(c => { const t = document.getElementById('code'); t.value = c; t.dispatchEvent(new Event('input', { bubbles: true })); }, code);
    await pg.click('#pcheck'); await pg.waitForSelector('#pmodal', { timeout: 90000 });
    ck('solve: the pop-up says all checks passed, on Blue Pill, first try', /All checks passed/.test(await pg.textContent('#pmodal')) && /Blue Pill · first try/.test(await pg.textContent('#pmodal')));
    ck('solve: problems solved 0 → 1 of 73', /0 →\s*1\s*of 73/.test(await pg.textContent('#pmodal .pmbox')));
    const nx = await pg.$eval('#pmodal a.pgo', a => a.getAttribute('href'));
    ck('solve: Next problem is an unsolved one on the same board', /^\/simulator\/\?problem=pr-blink&board=bluepill$/.test(nx), nx);
    await pg.keyboard.press('Escape'); ck('solve: Escape closes the pop-up', !(await pg.$('#pmodal')));
    ck('solve: the solution opens', /USART1->BRR/.test(await pg.textContent('[data-pp="sol"]')));
    const saved = await pg.evaluate(() => JSON.parse(localStorage.getItem('pf-practice')));
    ck('solve: saved for the website (solved, today, the board, the log)', saved.solved['pr-hello'] && saved.solved['pr-hello'].b === 'bluepill' && saved.days[today] === 1 && saved.log[0].id === 'pr-hello', saved);
    await pg.goto(U('/practice/'));
    ck('solve: the list shows it solved', await pg.$eval('.px-row[data-p="pr-hello"] .px-st', x => x.dataset.s) === 'solved');
    ck('no JavaScript errors', errs.length === 0, errs.slice(0, 3));
  } finally { await b.close(); srv.kill(); }
  console.log(fail ? fail + ' FAILED' : 'ALL PASSED (' + pass + ')'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
