// Student accounts in real Chrome: guests can read lessons but meet a sign-in card on the simulator and practice pages; signing up
// with the emailed code (read from the server log); progress from before accounts joins the account; "Mark as done" reaches the
// account; a second device gets it; sign out clears this browser. Not part of run-all.sh (needs Chrome and playwright-core).
// Run:  npm i --no-save playwright-core && node tests/browser/b_accounts.js
const { chromium } = require('playwright-core'); const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process'), http = require('http');
const root = path.resolve(__dirname, '../..'), PORT = 4300 + Math.floor(Math.random() * 400), U = p => `http://127.0.0.1:${PORT}${p}`;
let pass = 0, fail = 0; const ck = (n, c, d) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, d === undefined ? '' : JSON.stringify(d)); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dataFile = path.join(os.tmpdir(), 'pf-bacc-' + PORT + '.json'); let log = '';
  const env = { ...process.env, PORT: String(PORT), RATE: '1000', PF_DATA_FILE: dataFile, PF_MAIL_LOG: '1', ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: '' };
  delete env.DATABASE_URL; delete env.PF_OPEN_COMPILE; delete env.GOOGLE_CLIENT_ID; delete env.BREVO_API_KEY;
  const srv = cp.spawn('node', ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', c => log += c); srv.stderr.on('data', c => log += c);
  for (let i = 0; i < 300 && !/\[accounts\]/.test(log); i++) await sleep(100);
  const code = to => { const m = [...log.matchAll(/mail to (\S+): Your PinForge code: (\d{6})/g)].filter(x => x[1] === to); return m.length ? m[m.length - 1][2] : null; };
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const errs = []; const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    const ready = () => pg.waitForFunction(() => window.PFACC && window.PFACC.ready, null, { timeout: 8000 });

    // a guest
    await pg.goto(U('/courses/stm32-blue-pill/meet-the-blue-pill/0-1/')); await ready();
    ck('guest: a lesson can be read, with no sign-in card', !(await pg.$('#pf-gate')) && (await pg.textContent('main, .pf-body')).length > 2000);
    ck('guest: the header Log in goes to the sign-in page and back here', /\/signin\/\?next=%2Fcourses%2Fstm32-blue-pill/.test(await pg.$eval('[data-pf-header] a.pf-hx[href^="/signin/"]', a => a.getAttribute('href'))));
    // progress made before accounts existed, in this browser
    await pg.evaluate(() => localStorage.setItem('pf-progress', JSON.stringify({ 'stm32-blue-pill': ['0.2'] })));
    const md = await pg.$('[data-markdone]');
    if (md) { await md.click(); await sleep(200); }
    ck('guest: Mark as done asks to sign in and saves nothing', !!md && /Sign in to save your progress/.test(await pg.textContent('#pf-toast')) && JSON.parse(await pg.evaluate(() => localStorage.getItem('pf-progress')))['stm32-blue-pill'].length === 1);
    await pg.goto(U('/simulator/')); await ready();
    ck('guest: the simulator is covered by "Sign in to use the simulator"', await pg.isVisible('#pf-gate') && /Sign in to use the simulator/.test(await pg.textContent('#pf-gate')));
    const r401 = await pg.evaluate(() => fetch('/api/compile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'int main(void){for(;;);}', target: 'stm32f103' }) }).then(r => r.status));
    ck('guest: the server refuses to build code (401)', r401 === 401);
    await pg.goto(U('/practice/')); await ready();
    ck('guest: practice is covered by "Sign in to practice"', await pg.isVisible('#pf-gate') && /Sign in to practice/.test(await pg.textContent('#pf-gate')));

    // sign up from the card
    await pg.click('#pf-gate a.acc-btn.ghost'); await pg.waitForURL(/\/signin\/\?next=%2Fpractice%2F&mode=signup/); await ready();
    ck('sign-up page: the Create account tab is chosen; no Google button (Google is not set up here)', await pg.getAttribute('[data-tab="signup"]', 'aria-selected') === 'true' && await pg.isHidden('[data-acc-google]'));
    await pg.fill('[data-form="signup"] [name=name]', 'Asha'); await pg.fill('[data-form="signup"] [name=email]', 'asha.r@example.com'); await pg.fill('[data-form="signup"] [name=password]', 'short');
    await pg.click('[data-form="signup"] [type=submit]'); await sleep(300);
    ck('sign-up page: a short password gets a plain message', /at least 10 characters/.test(await pg.textContent('[data-acc-msg]')));
    await pg.fill('[data-form="signup"] [name=password]', 'my practice password');
    await pg.click('[data-form="signup"] [type=submit]'); await pg.waitForSelector('[data-step="code"]:not([hidden])');
    ck('sign-up page: the code step names the email', /asha\.r@example\.com/.test(await pg.textContent('[data-acc-to]')) && !!code('asha.r@example.com'));
    await pg.fill('[data-form="code"] [name=code]', '12345'); await pg.click('[data-form="code"] [type=submit]'); await sleep(200);
    ck('sign-up page: a 5-digit code is caught before sending', /6 digits/.test(await pg.textContent('[data-acc-msg]')));
    await pg.fill('[data-form="code"] [name=code]', code('asha.r@example.com')); await pg.click('[data-form="code"] [type=submit]');
    await pg.waitForURL(U('/practice/')); await ready(); await sleep(600);
    ck('signed up: back on practice, no sign-in card', !(await pg.$('#pf-gate')));
    ck('signed up: the header shows the account button with the first letter', /A/.test(await pg.textContent('.pf-me i')) && /Asha/.test(await pg.textContent('.pf-me')));
    const srvDoc = await pg.evaluate(() => fetch('/api/account/progress', { credentials: 'same-origin' }).then(r => r.json()));
    ck('signed up: progress from before accounts joined the account', srvDoc.ok && srvDoc.doc.lessons['stm32-blue-pill'] && srvDoc.doc.lessons['stm32-blue-pill'].includes('0.2'), srvDoc);
    const built = await pg.evaluate(() => fetch('/api/compile', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'int main(void){for(;;);}', target: 'stm32f103' }) }).then(r => r.json()));
    ck('signed in: code builds', built.ok === true, built.log);

    // a lesson marked done reaches the account
    await pg.goto(U('/courses/stm32-blue-pill/meet-the-blue-pill/0-1/')); await ready();
    await pg.click('[data-markdone]'); await sleep(2300);
    const d2 = await pg.evaluate(() => fetch('/api/account/progress', { credentials: 'same-origin' }).then(r => r.json()));
    ck('Mark as done is saved to the account within 2 s', d2.doc.lessons['stm32-blue-pill'].includes('0.1') && d2.doc.lessons['stm32-blue-pill'].includes('0.2'), d2.doc.lessons);
    // a second device
    const ctx2 = await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true });
    await ctx2.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const p2 = await ctx2.newPage(); p2.on('pageerror', e => errs.push(e.message));
    await p2.goto(U('/signin/?next=/courses/stm32-blue-pill/')); await p2.waitForFunction(() => window.PFACC && window.PFACC.ready);
    ck('phone: the sign-in page fits the width (no sideways scrolling)', await p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await p2.fill('[data-form="signin"] [name=email]', 'ASHA.R@example.com'); await p2.fill('[data-form="signin"] [name=password]', 'wrong password here');
    await p2.click('[data-form="signin"] [type=submit]'); await sleep(400);
    ck('phone: a wrong password gets a plain message', /email or the password is not right/.test(await p2.textContent('[data-acc-msg]')));
    await p2.fill('[data-form="signin"] [name=password]', 'my practice password'); await p2.click('[data-form="signin"] [type=submit]');
    await p2.waitForURL(U('/courses/stm32-blue-pill/')); await p2.waitForFunction(() => window.PFACC && window.PFACC.ready); await sleep(800);
    const lp = JSON.parse(await p2.evaluate(() => localStorage.getItem('pf-progress')) || '{}');
    ck('second device: the account\'s progress arrives (0.1 and 0.2 done)', (lp['stm32-blue-pill'] || []).includes('0.1') && (lp['stm32-blue-pill'] || []).includes('0.2'), lp);
    ck('second device: the course page counts them', /2 of 106/.test(await p2.textContent('[data-bar="course"] [data-text]')), await p2.textContent('[data-bar="course"] [data-text]'));
    // un-ticking on the phone, then the first device's next page load follows
    await p2.goto(U('/courses/stm32-blue-pill/meet-the-blue-pill/0-1/')); await p2.waitForFunction(() => window.PFACC && window.PFACC.ready); await sleep(300);
    await p2.click('[data-markdone]'); await sleep(2300);
    await pg.goto(U('/courses/stm32-blue-pill/')); await ready(); await sleep(800);
    const lp1 = JSON.parse(await pg.evaluate(() => localStorage.getItem('pf-progress')) || '{}');
    ck('a lesson un-ticked on one device is un-ticked on the other (not brought back)', !(lp1['stm32-blue-pill'] || []).includes('0.1') && (lp1['stm32-blue-pill'] || []).includes('0.2'), lp1);
    // sign out
    await pg.click('.pf-me'); await pg.click('.pf-me-menu [data-acc-signout]'); await pg.waitForURL(U('/')); await ready();
    ck('sign out: this browser no longer holds the progress', await pg.evaluate(() => localStorage.getItem('pf-progress') === null && localStorage.getItem('pf-sync') === null));
    ck('sign out: the header shows Log in again', !!(await pg.$('[data-pf-header] a.pf-hx[href^="/signin/"]')));
    await pg.goto(U('/simulator/')); await ready();
    ck('sign out: the simulator asks to sign in again', await pg.isVisible('#pf-gate'));
    // the same mailbox cannot make a second account
    await pg.goto(U('/signin/?mode=signup')); await ready();
    await pg.fill('[data-form="signup"] [name=name]', 'Asha 2'); await pg.fill('[data-form="signup"] [name=email]', 'Asha.R@Example.com'); await pg.fill('[data-form="signup"] [name=password]', 'another password 1');
    await pg.click('[data-form="signup"] [type=submit]'); await sleep(400);
    ck('no duplicates: the page says the account exists and switches to Sign in', /already exists/.test(await pg.textContent('[data-acc-msg]')) && await pg.getAttribute('[data-tab="signin"]', 'aria-selected') === 'true');
    ck('no JavaScript errors', errs.length === 0, errs);
  } catch (e) { ck('no crash', false, e.stack); }
  finally { await b.close(); srv.kill(); try { fs.unlinkSync(dataFile); } catch (e) {} }
  console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} (${pass}${fail ? ', ' + fail + ' failed' : ''})`);
  process.exit(fail ? 1 : 0);
})();
