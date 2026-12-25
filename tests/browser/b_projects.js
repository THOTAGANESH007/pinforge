// A student's own projects and sharing them, in real Chrome against a real server.js (25 Dec 2026):
// New project -> the simulator saves the code and the circuit by itself -> a reload opens it again -> rename -> Share -> it shows on
// Community -> another student remixes it into a copy of their own -> Your projects lists and deletes them -> an example can be
// saved as a project. Not part of run-all.sh (needs Chrome and playwright-core).
// Run:  npm i --no-save playwright-core && node tests/browser/b_projects.js
const { chromium } = require('playwright-core'); const path = require('path'), os = require('os'), cp = require('child_process'), fs = require('fs');
const root = path.resolve(__dirname, '../..'), PORT = 4700 + Math.floor(Math.random() * 400), U = p => `http://127.0.0.1:${PORT}${p}`;
let pass = 0, fail = 0; const ck = (n, c, d) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, d === undefined ? '' : JSON.stringify(d).slice(0, 400)); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dataFile = path.join(os.tmpdir(), 'pf-bproj-' + PORT + '.json'); let log = '';
  const env = { ...process.env, PORT: String(PORT), RATE: '1000', PF_DATA_FILE: dataFile, PF_MAIL_LOG: '1', ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: '', PF_CONTENT_SKIP: '*' };
  delete env.DATABASE_URL; delete env.PF_OPEN_COMPILE; delete env.GOOGLE_CLIENT_ID; delete env.BREVO_API_KEY;
  const srv = cp.spawn('node', ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', c => log += c); srv.stderr.on('data', c => log += c);
  for (let i = 0; i < 300 && !/\[accounts\]/.test(log); i++) await sleep(100);
  const code = to => { const m = [...log.matchAll(/mail to (\S+): Your PinForge code: (\d{6})/g)].filter(x => x[1] === to); return m.length ? m[m.length - 1][2] : null; };
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  async function student(name, email) {
    const ctx = await b.newContext({ viewport: { width: 1360, height: 860 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(name + ': ' + e.message));
    await pg.goto(U('/signin/'));
    const post = (p, body) => pg.evaluate(([p, body]) => fetch(p, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-PF': '1' }, body: JSON.stringify(body) }).then(r => r.json()), [p, body]);
    await post('/api/account/signup', { name, email, password: 'a long enough password' });
    await post('/api/account/verify', { email, code: code(email) });
    return pg;
  }
  const api = (pg, p) => pg.evaluate(p => fetch(p, { credentials: 'same-origin' }).then(r => r.json()), p);
  const ready = pg => pg.waitForFunction(() => window.PFACC && window.PFACC.ready, null, { timeout: 10000 });
  try {
    const A = await student('Asha Rani', 'asha@example.com');
    // ---- New project
    await A.goto(U('/simulator/new/')); await ready(A);
    ck('New project: no "Your projects" button before the first project', await A.isHidden('[data-minebtn]') && await A.isHidden('[data-mine]'));
    await A.click('[data-board="lpc1768"]'); await A.fill('#pn', 'Traffic test'); await A.click('[data-create]');
    await A.waitForURL(/\/simulator\/\?project=[a-z0-9]{10}$/, { timeout: 15000 }); await ready(A);
    const pid = new URL(A.url()).searchParams.get('project');
    await A.waitForFunction(() => document.getElementById('pjSave').textContent === 'Saved', null, { timeout: 10000 });
    ck('New project: the address becomes ?project=<id>, the name shows, the button says Saved', (await A.textContent('#pname')) === 'Traffic test' && await A.isVisible('#pjShare'));
    let pr = await api(A, '/api/account/projects/' + pid);
    ck('New project: saved in the account at once (LPC1768, blank main.c)', pr.ok && pr.project.board === 'lpc1768' && /lpc17xx\.h/.test(pr.project.code), pr);
    // ---- change the code and the circuit: saved by itself
    await A.evaluate(() => { const c = document.getElementById('code'); c.value = c.value.replace('/* your code here */', '/* MARK-42 */'); c.dispatchEvent(new Event('input', { bubbles: true })); });
    await A.evaluate(() => { parts.push({ id: 'led1', type: 'led', x: 520, y: 220, rot: 0, val: 2048, pos: 0, kdown: [], down: false, attrs: { color: 'red' } }); wires.push(['lpc1768:P0.22', 'led1:A', 'green']); ver++; draw(); });
    await sleep(2500);
    pr = await api(A, '/api/account/projects/' + pid);
    ck('Changes are saved by themselves within a few seconds (code and circuit)', pr.project.code.includes('MARK-42') && pr.project.circuit.parts.length === 1 && pr.project.circuit.wires.length === 1, pr.project && pr.project.circuit);
    // ---- reload: it comes back
    await A.reload(); await ready(A);
    await A.waitForFunction(() => document.getElementById('pjSave').textContent === 'Saved', null, { timeout: 10000 });
    const back = await A.evaluate(() => ({ code: FW.src, parts: parts.map(p => p.id), wires: wires.length, board: BRD.id, name: document.getElementById('pname').textContent }));
    ck('Reload: the project opens again with its code, circuit, board and name', back.code.includes('MARK-42') && back.parts.join() === 'led1' && back.wires === 1 && back.board === 'lpc1768' && back.name === 'Traffic test', back);
    // ---- rename by clicking the name
    await A.click('#pname'); await A.keyboard.press('Control+A'); await A.keyboard.type('Traffic light v2'); await A.keyboard.press('Enter');
    await sleep(2500); pr = await api(A, '/api/account/projects');
    ck('Rename: clicking the name renames the project in the account', pr.projects[0].name === 'Traffic light v2', pr);
    // ---- share
    await A.click('#pjShare'); await A.fill('#pjTitle', 'Traffic light on the LPC1768'); await A.fill('#pjAbout', 'Red, then green.'); await A.click('#pjGo');
    await A.waitForFunction(() => /Shared\./.test(document.getElementById('pjMsg').textContent), null, { timeout: 8000 });
    let cm = await api(A, '/api/community');
    ck('Share: the project is on the Community list with the short author name', cm.projects.length === 1 && cm.projects[0].title === 'Traffic light on the LPC1768' && cm.projects[0].author === 'Asha R.', cm);
    // ---- Your projects on the New project page
    await A.goto(U('/simulator/new/')); await ready(A); await A.waitForSelector('[data-minebtn]:not([hidden])'); await A.click('[data-minebtn]');
    await A.waitForSelector('[data-mine]:not([hidden]) li');
    ck('Your projects: the button swaps the form for the list (the form is hidden)', await A.isHidden('[data-create]') && /#mine$/.test(A.url()));
    const mine = await A.$$eval('[data-minelist] li', l => l.map(x => x.textContent));
    ck('Your projects: lists it with its board and "shared on Community"', mine.length === 1 && /Traffic light v2/.test(mine[0]) && /LPC1768/.test(mine[0]) && /shared on Community/.test(mine[0]), mine);
    // ---- Community page
    await A.goto(U('/community/')); await A.waitForSelector('[data-shared] article');
    const card = await A.textContent('[data-shared] article');
    ck('Community: the shared card shows title, author, board, part and what it does', /Traffic light on the LPC1768/.test(card) && /by Asha R\./.test(card) && /LPC1768/.test(card) && /Red, then green\./.test(card) && /LED/.test(card), card);
    ck('Community: no made-up sample projects any more', !/meera_k|arjun\.dev/.test(await A.textContent('body')));
    // ---- another student remixes it
    const B = await student('Kiran', 'kiran@example.com');
    await B.goto(U('/community/')); await B.waitForSelector('[data-shared] article');
    await B.click('[data-shared] article a:has-text("Remix")');
    await B.waitForURL(/\/simulator\/\?project=[a-z0-9]{10}$/, { timeout: 15000 });
    await B.waitForFunction(() => document.getElementById('pjSave').textContent === 'Saved', null, { timeout: 10000 });
    const bid = new URL(B.url()).searchParams.get('project'), bp = await api(B, '/api/account/projects/' + bid);
    ck('Remix: the other student gets an own copy (new id, same code and circuit)', bid !== pid && bp.ok && bp.project.code.includes('MARK-42') && bp.project.circuit.parts.length === 1 && bp.project.name === 'Traffic light on the LPC1768', bp);
    cm = await api(B, '/api/community');
    ck('Remix: the count goes up to 1', cm.projects[0].remixes === 1, cm);
    ck('Remix: the original student\'s project is untouched', (await api(A, '/api/account/projects/' + pid)).project.name === 'Traffic light v2');
    // ---- the admin: Students and the shared projects (hide one)
    const actx = await b.newContext({ viewport: { width: 1360, height: 860 } }), AD = await actx.newPage(); AD.on('pageerror', e => errs.push('admin: ' + e.message));
    await AD.goto(U('/admin/'));
    const tok = (log.match(/#setup=([\w-]+)/) || [])[1];
    const su = await AD.evaluate(t => fetch('/admin/api/setup', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-PF-Admin': '1' }, body: JSON.stringify({ token: t, name: 'Owner', password: 'owner password 1' }) }).then(r => r.text()), tok);
    ck('Admin: the owner sets a password from the setup link', /"ok":true/.test(su), [tok, su]);
    await AD.goto(U('/admin/#/students')); await AD.reload(); await AD.waitForSelector('table.ad-t tbody tr', { timeout: 8000 });
    const st = await AD.$$eval('table.ad-t tbody tr', l => l.map(x => x.textContent));
    ck('Admin Students: both students listed with email, projects and shares', st.length === 2 && st.some(x => /asha@example\.com/.test(x) && /1 \(1 shared\)/.test(x)) && st.some(x => /kiran@example\.com/.test(x)), st);
    await AD.goto(U('/admin/#/projects')); await AD.waitForFunction(() => /Traffic light on the LPC1768/.test(document.body.textContent), null, { timeout: 8000 });
    const row = AD.locator('tr', { hasText: 'Traffic light on the LPC1768' });
    ck('Admin Community projects: the shared one is listed with its author and 1 remix', /Asha R\./.test(await row.textContent()) && /1/.test(await row.textContent()));
    await row.locator('input[type=checkbox]').uncheck(); await sleep(600);
    ck('Admin: unticking Shown takes it off the Community list', (await api(B, '/api/community')).projects.length === 0);
    await row.locator('input[type=checkbox]').check(); await sleep(600);
    ck('Admin: ticking it again brings it back', (await api(B, '/api/community')).projects.length === 1);
    // ---- an example saved as a project
    await B.goto(U('/simulator/?example=blink')); await ready(B);
    ck('Example: the button offers "Save as my project"', (await B.textContent('#pjSave')) === 'Save as my project' && await B.isHidden('#pjShare'));
    await B.click('#pjSave'); await B.waitForURL(/\?project=/); await sleep(1500);
    const bl = await api(B, '/api/account/projects');
    ck('Example: saved as the student\'s own project', bl.projects.length === 2 && bl.projects.some(x => x.parts >= 0 && x.id === new URL(B.url()).searchParams.get('project')), bl);
    // ---- the part inspector links to the part's Reference page
    const ref = await B.evaluate(async () => { const t = parts[0]; sel = { k: 'p', id: t.id }; barKey = ''; bar(); const a = document.querySelector('#insp a.iref'); if (!a) return null; const r = await fetch(a.getAttribute('href')); return { type: t.type, href: a.getAttribute('href'), blank: a.target, st: r.status, html: await r.text() }; });
    ck('Part inspector: a "Datasheet" link opens the part\'s Reference page in a new tab', ref && ref.href === '/reference/parts/' + ref.type + '/' && ref.blank === '_blank' && ref.st === 200 && /Datasheet|datasheet/.test(ref.html), ref && { ...ref, html: ref.html.slice(0, 80) });
    // ---- delete from Your projects (two clicks)
    await B.goto(U('/simulator/new/#mine')); await ready(B); await B.waitForSelector('[data-mine]:not([hidden]) [data-minelist] li');
    await B.click('[data-minelist] li >> nth=0 >> [data-del]');
    ck('Delete: the first click only asks "Delete for good?"', /Delete for good\?/.test(await B.textContent('[data-minelist] li >> nth=0 >> [data-del]')));
    await B.click('[data-minelist] li >> nth=0 >> [data-del]'); await sleep(800);
    ck('Delete: the second click deletes it', (await api(B, '/api/account/projects')).projects.length === 1 && (await B.$$('[data-minelist] li')).length === 1);
    // ---- home page: no dead links; the example cards until three projects are shared, then the students' own
    await A.goto(U('/')); await sleep(800);
    const home = await A.evaluate(() => ({ dead: document.querySelectorAll('a[href="#"]:not([data-acc-signout])').length, h: document.querySelector('[data-homeh]').textContent,
      cards: [...document.querySelectorAll('[data-homeshared] a.card')].map(a => a.getAttribute('href')), band: document.querySelector('a.btn[href^="/contact/"]') && document.querySelector('a.btn[href^="/contact/"]').textContent,
      links: [...document.querySelectorAll('footer a')].map(a => a.getAttribute('href')) }));
    ck('Home: no link goes to "#", the classroom button goes to Contact', home.dead === 0 && home.band === 'Talk to us about classrooms', home);
    ck('Home: with one shared project the cards are the three examples (no made-up authors)', home.h === 'Try a project' && home.cards.join() === '/simulator/?example=hcsr04_distance,/simulator/?example=lpc_spi_tft,/simulator/?example=ds3231_lcd_clock' && !/arjun\.dev|meera_k|lab-ece/.test(await A.content()), home);
    const st2 = await A.evaluate(async l => { const o = {}; for (const h of l) o[h] = (await fetch(h)).status; return o; }, [...new Set(home.links.concat(home.cards, ['/about/', '/contact/']))]);
    ck('Home: every footer link and example card opens (200)', Object.values(st2).every(x => x === 200), st2);
    const fake = n => ({ id: ('abcdef12345' + n).slice(-12), title: 'Shared project ' + n, about: '', board: 'bluepill', author: 'Student ' + n, created: '2026-12-25T10:00:00Z', parts: ['led'], remixes: 0 });
    await A.route('**/api/community', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, projects: [fake(1), fake(2), fake(3), fake(4)] }) }));
    await A.reload(); await A.waitForFunction(() => document.querySelector('[data-homeh]').textContent === 'Made by students', null, { timeout: 5000 });
    ck('Home: with three or more shared projects it shows the newest three by students', (await A.$$eval('[data-homeshared] article', l => l.map(x => x.textContent))).join('|').match(/Shared project [123]/g).length === 3);
    await A.unroute('**/api/community');
    // ---- About page
    await A.goto(U('/about/'));
    ck('About page: says what PinForge is, the three boards, and links to Contact', /About PinForge/.test(await A.textContent('h1')) && /Blue Pill/.test(await A.textContent('main')) && /NUCLEO-F411RE/.test(await A.textContent('main')) && await A.locator('main a[href="/contact/"]').count() === 1);
    // ---- Contact page: a signed-in student writes about a class; the team reads it in the admin
    await A.goto(U('/contact/?topic=classroom')); await ready(A); await sleep(300);
    const pre = await A.evaluate(() => { const f = document.querySelector('[data-contact]'); return { name: f.name.value, email: f.email.value, topic: f.topic.value, role: f.role.value, room: !document.querySelector('[data-classroom]').hidden }; });
    ck('Contact: from the classroom button it is about a class, with college and size fields, and the name and email filled in', pre.name === 'Asha Rani' && pre.email === 'asha@example.com' && pre.topic === 'classroom' && pre.role === 'teacher' && pre.room, pre);
    await A.click('.ct-go');
    ck('Contact: an empty message is stopped with a plain note', /Write a little more/.test(await A.textContent('[data-ctmsg]')));
    await A.fill('[name=org]', 'Test College'); await A.fill('[name=size]', '45'); await A.fill('[name=message]', 'We run a Blue Pill lab for 45 students. Can we use PinForge?');
    await A.click('.ct-go'); await A.waitForFunction(() => /Thanks/.test(document.querySelector('[data-ctmsg]').textContent), null, { timeout: 8000 });
    ck('Contact: sending shows "Thanks" and clears the message', /We will answer at asha@example\.com/.test(await A.textContent('[data-ctmsg]')) && (await A.inputValue('[name=message]')) === '');
    await A.selectOption('[name=topic]', 'question');
    ck('Contact: the college fields hide for other topics', await A.isHidden('[data-classroom]'));
    await AD.goto(U('/admin/#/messages')); await AD.reload(); await AD.waitForSelector('[data-msg]', { timeout: 8000 });
    const mcard = AD.locator('[data-msg]').first(), ctext = await mcard.textContent();
    ck('Admin Messages: the message shows with name, email, college, size and text', /Asha Rani/.test(ctext) && /asha@example\.com/.test(ctext) && /Test College/.test(ctext) && /45 students/.test(ctext) && /Blue Pill lab/.test(ctext) && /Classroom/.test(ctext), ctext);
    ck('Admin: the side bar has Messages', await AD.locator('.ad-links a[href="#/messages"]').count() === 1);
    await mcard.locator('button', { hasText: 'Mark as answered' }).click(); await sleep(500);
    ck('Admin Messages: "Mark as answered" takes it off the Open list', await AD.locator('[data-msg]').count() === 0 && /No open messages/.test(await AD.textContent('main')));
    await AD.locator('main button', { hasText: 'All' }).click();
    ck('Admin Messages: "All" shows it again', await AD.locator('[data-msg]').count() === 1);
    await AD.locator('[data-msg] button', { hasText: 'Delete' }).click();
    ck('Admin Messages: Delete asks "Delete for good?" first', /Delete for good\?/.test(await AD.locator('[data-msg] button.bad').textContent()));
    await AD.locator('[data-msg] button.bad').click(); await sleep(500);
    ck('Admin Messages: the second click deletes it', await AD.locator('[data-msg]').count() === 0 && (await AD.evaluate(() => fetch('/admin/api/messages', { credentials: 'same-origin', headers: { 'X-PF-Admin': '1' } }).then(r => r.json()))).messages.length === 0);
    // ---- a project id that belongs to someone else
    await B.goto(U('/simulator/?project=' + pid)); await ready(B); await sleep(1500);
    ck('Someone else\'s project id: "Project not found", nothing of theirs shows', (await B.textContent('#pname')) === 'Project not found' && !(await B.evaluate(() => (FW.src || '').includes('MARK-42'))));
    ck('no script errors', errs.length === 0, errs);
  } catch (e) { ck('no crash', false, e.stack); }
  finally { await b.close(); srv.kill(); try { fs.unlinkSync(dataFile); } catch (e) {} }
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
