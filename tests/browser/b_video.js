// The protected video player in real Chrome (site/video-player.js, admin/video.js): signed out it asks to sign in; signed in it plays the
// locked pieces from memory (no file address to save, no download button, no right-click menu, no picture-in-picture), shows the email
// moving across the picture, seeks, stops when the watermark is removed, and stops on the first screen when the same account starts it on
// a second one. Also the attacks from inside the page: fetching the video's address, and grabbing every key at once.
// Not part of run-all.sh: it needs Chrome and playwright-core.
// Run:  npm i --no-save playwright-core && PF_VIDEO_SECRET=<the secret media/demo was packed with> node tests/browser/b_video.js
const { chromium } = require('playwright-core'); const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process'), http = require('http');
const root = path.resolve(__dirname, '../..'), PORT = 4200 + Math.floor(Math.random() * 400), GPORT = PORT + 1, U = p => `http://127.0.0.1:${PORT}${p}`;
let pass = 0, fail = 0; const ck = (n, c, d) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, d === undefined ? '' : JSON.stringify(d)); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function req(p, jar) {
  return new Promise((res, rej) => {
    http.get({ port: PORT, path: p, headers: jar.c ? { Cookie: jar.c } : {} }, x => {
      x.resume(); const sc = x.headers['set-cookie'];
      if (sc) for (const c of sc) { const kv = c.split(';')[0], i = kv.indexOf('='); const m = new Map((jar.c || '').split('; ').filter(Boolean).map(s => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)])); m.set(kv.slice(0, i), kv.slice(i + 1)); jar.c = [...m].map(([a, b]) => a + '=' + b).join('; '); }
      x.on('end', () => res(x));
    }).on('error', rej);
  });
}
(async () => {
  if (!process.env.PF_VIDEO_SECRET) { console.log('Set PF_VIDEO_SECRET to the secret media/demo was packed with.'); process.exit(1); }
  const gsrv = http.createServer((q, s) => { let b = ''; q.on('data', c => b += c); q.on('end', () => {
    const email = (new URLSearchParams(b).get('code') || '').split('|')[0], part = o => Buffer.from(JSON.stringify(o)).toString('base64url');
    s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify({ id_token: part({ alg: 'RS256' }) + '.' + part({ iss: 'https://accounts.google.com', aud: 'cid', sub: 'g-' + email, email, email_verified: true, name: 'Meena', exp: Math.floor(Date.now() / 1000) + 600 }) + '.sig' }));
  }); }).listen(GPORT);
  const dataFile = path.join(os.tmpdir(), 'pf-bvid-' + PORT + '.json');
  const env = { ...process.env, PORT: String(PORT), PF_DATA_FILE: dataFile, ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: '', PF_CONTENT_SKIP: '*',
    GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_AUTH_URL: `http://localhost:${GPORT}/auth`, GOOGLE_TOKEN_URL: `http://localhost:${GPORT}/token` };
  delete env.DATABASE_URL; delete env.BREVO_API_KEY;
  let log = ''; const srv = cp.spawn('node', ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] }); srv.stdout.on('data', c => log += c); srv.stderr.on('data', c => log += c);
  for (let i = 0; i < 200 && !/\[accounts\] Google/.test(log); i++) await sleep(100);
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  try {
    // signed out
    const ctx0 = await b.newContext({ viewport: { width: 1280, height: 860 } }), g = await ctx0.newPage();
    await g.goto(U('/videos/demo/')); await g.waitForTimeout(900);
    ck('signed out: the player asks to sign in', /Sign in to watch/.test(await g.textContent('.pfv')) && await g.isVisible('.pfv-msg a[href^="/signin/"]'));
    await ctx0.close();
    // sign in (the cookie from the server's own Google sign-in, given to the browser)
    const jar = {}; let r = await req('/api/account/google/start?next=/videos/demo/', jar);
    const st = new URL(r.headers.location).searchParams.get('state'); await req('/api/account/google/callback?state=' + st + '&code=' + encodeURIComponent('meena.s@gmail.com|yes'), jar);
    const cookies = jar.c.split('; ').map(s => ({ name: s.slice(0, s.indexOf('=')), value: s.slice(s.indexOf('=') + 1), domain: '127.0.0.1', path: '/' }));
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } }); await ctx.addCookies(cookies);
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(U('/videos/demo/')); await pg.waitForTimeout(800);
    ck('signed in: a play button, no message', await pg.isVisible('.pfv-big') && !(await pg.isVisible('.pfv-msg')));
    await pg.click('.pfv-big'); await pg.waitForTimeout(6000);
    const s1 = await pg.evaluate(() => { const v = document.querySelector('.pfv-video'), m = document.querySelector('.pfv-mark'); return { t: v.currentTime, paused: v.paused, src: v.src, controls: v.controls, pip: v.disablePictureInPicture, list: v.getAttribute('controlslist'), mark: m.textContent, op: getComputedStyle(m).opacity, dur: v.duration }; });
    ck('it plays', s1.t > 3 && !s1.paused, s1);
    ck('the video has no file address (blob: from memory) and no browser controls, download or picture-in-picture', /^blob:/.test(s1.src) && !s1.controls && s1.pip && /nodownload/.test(s1.list), s1);
    ck('the watermark shows the student\'s email', /^meena\.s@gmail\.com · [0-9A-F]{6}$/.test(s1.mark) && +s1.op >= 0.5, s1);
    const ctxBlocked = await pg.evaluate(() => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector('.pfv-video').dispatchEvent(e); return e.defaultPrevented; });
    ck('right-click menu is blocked on the video', ctxBlocked);
    const pos1 = await pg.evaluate(() => document.querySelector('.pfv-mark').style.left); await pg.waitForTimeout(7500);
    const pos2 = await pg.evaluate(() => document.querySelector('.pfv-mark').style.left);
    ck('the watermark moves', pos1 !== pos2, [pos1, pos2]);
    const fetched = await pg.evaluate(async () => { try { const r = await fetch(document.querySelector('.pfv-video').src); const b = await r.blob(); return 'got ' + b.size; } catch (e) { return 'refused'; } });
    ck('fetching the video\'s address gets nothing', fetched === 'refused' || fetched === 'got 0', fetched);
    // seek forward
    await pg.evaluate(() => { document.querySelector('.pfv-video').currentTime = 30; }); await pg.waitForTimeout(3500);
    const s2 = await pg.evaluate(() => ({ t: document.querySelector('.pfv-video').currentTime, paused: document.querySelector('.pfv-video').paused }));
    ck('seeking forward plays on from there', s2.t > 30.5 && !s2.paused, s2);
    // a second screen with the same account
    const pg2 = await ctx.newPage(); await pg2.goto(U('/videos/demo/')); await pg2.waitForTimeout(600); await pg2.click('.pfv-big'); await pg2.waitForTimeout(4000);
    const t2 = await pg2.evaluate(() => document.querySelector('.pfv-video').currentTime);
    ck('the second screen plays', t2 > 1.5, t2);
    let first = ''; for (let i = 0; i < 30 && !/another screen/.test(first); i++) { await pg.waitForTimeout(1000); first = (await pg.isVisible('.pfv-msg')) ? await pg.textContent('.pfv-msg') : ''; }
    ck('...and the first screen stops with "another screen"', /another screen/.test(first) && await pg.evaluate(() => document.querySelector('.pfv-video').paused), first);
    await pg.close();
    // removing the watermark stops the video
    await pg2.evaluate(() => document.querySelector('.pfv-mark').remove()); await pg2.waitForTimeout(1200);
    const s3 = await pg2.evaluate(() => ({ paused: document.querySelector('.pfv-video').paused, msg: document.querySelector('.pfv-msg') && !document.querySelector('.pfv-msg').hidden ? document.querySelector('.pfv-msg').textContent : '' }));
    ck('removing the watermark stops the video', s3.paused && /protection was changed/.test(s3.msg), s3);
    await pg2.reload(); await pg2.waitForTimeout(700);
    // hiding it with a style stops it too
    await pg2.click('.pfv-big'); await pg2.waitForTimeout(2500);
    await pg2.evaluate(() => { document.querySelector('.pfv-mark').style.opacity = '0'; }); await pg2.waitForTimeout(1200);
    ck('making the watermark invisible stops the video', await pg2.evaluate(() => document.querySelector('.pfv-video').paused && !document.querySelector('.pfv-msg').hidden));
    // a download script run inside the page: a new pass, then every key at once
    const grab = await pg2.evaluate(async () => {
      const p = await (await fetch('/api/video/demo/pass', { method: 'POST', headers: { 'X-PF': '1' } })).json(), base = p.playlist.replace('index.m3u8', '');
      const codes = []; for (let i = 0; i < 13; i++) codes.push((await fetch(base + 'k/' + i)).status);
      for (let i = 0; i < 6; i++) codes.push((await fetch(base + 'k/12')).status);
      return codes;
    });
    ck('a script that grabs every key gets only the first few, then the pass is ended', grab.slice(0, 7).every(c => c === 200) && grab.slice(7).every(c => c === 429), grab.join(' '));
    ck('...and the server notes it', /\[video\] download-blocked meena\.s@gmail\.com/.test(log));
    ck('no page errors', !errs.length, errs);
    await ctx.close();
    // the video inside a lesson article: lesson 0.8 "Using PinForge" has "video: demo" (content/lpc1768/lpc1768-0-8.md)
    const LESSON = '/courses/lpc1768/before-the-chip/0-8/';
    const ctx3 = await b.newContext({ viewport: { width: 1280, height: 860 } }), g3 = await ctx3.newPage();
    await g3.goto(U(LESSON)); await g3.waitForTimeout(900);
    ck('lesson page, signed out: the article is there and its video asks to sign in', await g3.isVisible('article.md') && /Sign in to watch/.test(await g3.textContent('main .pfv')));
    await ctx3.close();
    const jar2 = {}; r = await req('/api/account/google/start?next=' + LESSON, jar2);
    const st2 = new URL(r.headers.location).searchParams.get('state'); await req('/api/account/google/callback?state=' + st2 + '&code=' + encodeURIComponent('ravi.k@gmail.com|yes'), jar2);
    const ctx4 = await b.newContext({ viewport: { width: 1280, height: 860 } });
    await ctx4.addCookies(jar2.c.split('; ').map(s => ({ name: s.slice(0, s.indexOf('=')), value: s.slice(s.indexOf('=') + 1), domain: '127.0.0.1', path: '/' })));
    const p4 = await ctx4.newPage(); const errs4 = []; p4.on('pageerror', e => errs4.push(e.message));
    await p4.goto(U(LESSON)); await p4.waitForTimeout(800);
    const order = await p4.evaluate(() => { const v = document.querySelector('main .pfv'), h = document.querySelector('main h1'), a = document.querySelector('main article.md'); return !!(v && h && a && (h.compareDocumentPosition(v) & 4) && (v.compareDocumentPosition(a) & 4)); });
    ck('lesson page: the video sits under the title, above the article', order);
    await p4.click('.pfv-big'); await p4.waitForTimeout(5000);
    const s4 = await p4.evaluate(() => { const v = document.querySelector('.pfv-video'); return { t: v.currentTime, paused: v.paused, src: v.src, mark: document.querySelector('.pfv-mark').textContent }; });
    ck('lesson page, signed in: the video plays with the student\'s email on it, from memory', s4.t > 2.5 && !s4.paused && /^blob:/.test(s4.src) && /^ravi\.k@gmail\.com · /.test(s4.mark), s4);
    await p4.screenshot({ path: path.join(os.tmpdir(), 'b_video_lesson.png') });
    ck('lesson page: no page errors', !errs4.length, errs4);
    await ctx4.close();
  } catch (e) { ck('no crash', false, e.stack); }
  finally { await b.close(); srv.kill(); gsrv.close(); try { fs.unlinkSync(dataFile); } catch (e) {} }
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
