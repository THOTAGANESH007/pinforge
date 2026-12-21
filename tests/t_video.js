// Protected videos (admin/video.js, tools/pack-video.js) through a real server.js: the locked pieces, the sealed video key, the pass of a
// signed-in student, one screen at a time, keys only as fast as watching, the end of a pass that downloads too fast, expiry, and that
// nothing of a video is reachable as a plain file. Run: node tests/t_video.js   (needs ffmpeg for packing a test clip)
'use strict';
const cp = require('child_process'), http = require('http'), path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const root = path.join(__dirname, '..'), PORT = 3000 + Math.floor(Math.random() * 900) + 6000, GPORT = PORT + 1;
const V = require('../admin/video.js'), PACK = require('../tools/pack-video.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, failc = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('PASS ' + name); } else { failc++; console.log('FAIL ' + name + (info !== undefined ? '  ' + String(typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 300) : '')); } };

function req(method, p, jar, headers) {
  return new Promise((res, rej) => {
    const h = Object.assign({ 'X-PF': '1' }, jar && jar.c ? { Cookie: jar.c } : {}, headers || {});
    const r = http.request({ port: PORT, path: p, method, headers: h }, x => {
      const b = []; x.on('data', c => b.push(c));
      x.on('end', () => {
        const sc = x.headers['set-cookie'];
        if (jar && sc) for (const c of sc) { const [kv] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); const m = new Map((jar.c || '').split('; ').filter(Boolean).map(s => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)])); if (v) m.set(k, v); else m.delete(k); jar.c = [...m].map(([a, b2]) => a + '=' + b2).join('; '); }
        const buf = Buffer.concat(b); let j = null; try { j = JSON.parse(buf.toString()); } catch (e) {}
        res({ s: x.statusCode, j, b: buf, d: buf.toString(), h: x.headers });
      });
    });
    r.on('error', rej); r.end();
  });
}
const unscramble = (raw, sec, i) => { const m = crypto.createHmac('sha256', sec).update('k:' + i).digest(); return Buffer.from(raw.map((x, j) => x ^ m[j])); };
const isTs = b => b.length >= 564 && b[0] === 0x47 && b[188] === 0x47 && b[376] === 0x47;

(async () => {
  const SECRET = crypto.randomBytes(36).toString('base64url');
  // ---------- pure functions ----------
  const vk = crypto.randomBytes(32), w = V.wrap(SECRET, vk);
  ok('the video key comes back with the right secret', V.unwrap(SECRET, w).equals(vk));
  let bad = false; try { V.unwrap(SECRET + 'x', w); } catch (e) { bad = true; }
  ok('a wrong secret cannot open the video key', bad);
  const plain = Buffer.alloc(188 * 4, 0x47), locked = V.lock(vk, 3, plain);
  const d0 = crypto.createDecipheriv('aes-128-cbc', V.segKey(vk, 3), V.segIv(vk, 3));
  ok('a piece unlocks with its own key and IV', Buffer.concat([d0.update(locked), d0.final()]).equals(plain));
  ok('each piece has a different key', !V.segKey(vk, 1).equals(V.segKey(vk, 2)));
  const ps = crypto.randomBytes(32);
  ok('a scrambled key unscrambles with the pass secret only', unscramble(V.scramble(vk, ps, 5), ps, 5).equals(V.segKey(vk, 5)) && !unscramble(V.scramble(vk, ps, 5), crypto.randomBytes(32), 5).equals(V.segKey(vk, 5)));

  // ---------- packing a test clip ----------
  const ff = cp.spawnSync('ffmpeg', ['-version']).status === 0;
  if (!ff) { console.log('SKIP the rest: ffmpeg is not installed'); console.log(`\n${pass} passed, ${failc} failed`); process.exit(failc ? 1 : 0); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pfvt-')), media = path.join(tmp, 'media'), clip = path.join(tmp, 'clip.mp4');
  cp.spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=25:duration=10', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=10', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', clip]);
  const meta = PACK.pack(clip, 'clip', 'Test clip', media, SECRET);
  ok('packing: 10 s in pieces of 4 s (4 + 4 + 2), with sound', meta.segs.length === 3 && Math.abs(meta.segs.reduce((a, s) => a + s.d, 0) - 10) < 0.2 && meta.audio, meta.segs);
  const raw0 = fs.readFileSync(path.join(media, 'clip', '0.seg'));
  ok('packing: the stored pieces are locked (no video in them)', !isTs(raw0) && raw0.length % 16 === 0);
  ok('packing: meta.json holds no plain key', !/[0-9a-f]{64}/.test(fs.readFileSync(path.join(media, 'clip', 'meta.json'), 'utf8')) && typeof meta.wrapped === 'string');
  let tooShort = false; try { PACK.pack(clip, 'x', 'x', media, 'short'); } catch (e) { tooShort = /PF_VIDEO_SECRET/.test(e.message); }
  ok('packing refuses a missing or short secret', tooShort);

  // ---------- the server ----------
  const gsrv = http.createServer((q, s) => {
    let b = ''; q.on('data', c => b += c); q.on('end', () => {
      const f = new URLSearchParams(b), [email] = (f.get('code') || '').split('|');
      const part = o => Buffer.from(JSON.stringify(o)).toString('base64url');
      const tok = part({ alg: 'RS256' }) + '.' + part({ iss: 'https://accounts.google.com', aud: 'cid', sub: 'g-' + email, email, email_verified: true, name: 'G User', exp: Math.floor(Date.now() / 1000) + 600 }) + '.sig';
      s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify({ id_token: tok }));
    });
  }).listen(GPORT);
  const dataFile = path.join(os.tmpdir(), 'pf-vid-' + PORT + '.json');
  const env = Object.assign({}, process.env, { PORT: String(PORT), PF_DATA_FILE: dataFile, ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: '', PF_CONTENT_SKIP: '*',
    GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_AUTH_URL: 'http://localhost:' + GPORT + '/auth', GOOGLE_TOKEN_URL: 'http://localhost:' + GPORT + '/token',
    PF_VIDEO_DIR: media, PF_VIDEO_SECRET: SECRET, PF_VIDEO_START: '4', PF_VIDEO_BUCKET: '8', PF_VIDEO_RATE: '2', PF_VIDEO_IDLE_MS: '3000' });
  delete env.DATABASE_URL; delete env.BREVO_API_KEY; delete env.PF_MAIL_LOG;
  let log = '';
  const srv = cp.spawn('node', ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', c => log += c); srv.stderr.on('data', c => log += c);
  const signIn = async email => {
    const jar = {}; let r = await req('GET', '/api/account/google/start?next=/videos/demo/', jar);
    const st = new URL(r.h.location).searchParams.get('state');
    r = await req('GET', '/api/account/google/callback?state=' + st + '&code=' + encodeURIComponent(email + '|yes'), jar);
    return jar;
  };
  try {
    for (let i = 0; i < 200 && !/\[accounts\] Google/.test(log) && !/could not start/.test(log); i++) await sleep(100);
    let r = await req('POST', '/api/video/clip/pass', {});
    ok('a guest gets no pass: sign in first', r.s === 401 && r.j && r.j.signin === true, r.d);
    const meena = await signIn('meena.s@gmail.com'), ravi = await signIn('ravi.kumar@gmail.com');
    r = await req('POST', '/api/video/clip/pass', meena, { 'X-PF': '' });
    ok('a pass needs the page\'s own header (no cross-site form can ask for one)', r.s === 403);
    r = await req('GET', '/api/video/clip/pass', meena);
    ok('a pass needs POST', r.s === 405);
    r = await req('POST', '/api/video/nosuch/pass', meena);
    ok('an unknown video: 404', r.s === 404);
    r = await req('POST', '/api/video/..%2F..%2Fadmin/pass', meena);
    ok('a video id cannot climb out of the media folder', r.s === 404);
    r = await req('POST', '/api/video/clip/pass', meena);
    const p1 = r.j;
    ok('a signed-in student gets a pass: playlist, secret, a watermark with the email', r.s === 200 && p1.ok && /index\.m3u8$/.test(p1.playlist) && /^meena\.s@gmail\.com · [0-9A-F]{6}$/.test(p1.mark) && Buffer.from(p1.sec, 'base64').length === 32, r.d);
    r = await req('GET', p1.playlist, meena);
    const pl = r.d, base = p1.playlist.replace('index.m3u8', '');
    ok('the playlist: a key line per piece, no caching', r.s === 200 && (pl.match(/#EXT-X-KEY:METHOD=AES-128,URI="k\/\d+",IV=0x[0-9a-f]{32}/g) || []).length === 3 && /no-store/.test(r.h['cache-control']) && /#EXT-X-ENDLIST/.test(pl), pl.slice(0, 300));
    const ivs = [...pl.matchAll(/IV=0x([0-9a-f]{32})/g)].map(m => Buffer.from(m[1], 'hex'));
    r = await req('GET', base + 'k/0', meena); const k0 = r.b;
    const s0 = await req('GET', base + 's/0.ts', meena);
    const dk = crypto.createDecipheriv('aes-128-cbc', unscramble(k0, Buffer.from(p1.sec, 'base64'), 0), ivs[0]);
    ok('piece 0 plays: its key (unscrambled with the pass secret) unlocks it into video', r.s === 200 && k0.length === 16 && s0.s === 200 && isTs(Buffer.concat([dk.update(s0.b), dk.final()])));
    let rawKeyWorks = true; try { const d = crypto.createDecipheriv('aes-128-cbc', k0, ivs[0]); rawKeyWorks = isTs(Buffer.concat([d.update(s0.b), d.final()])); } catch (e) { rawKeyWorks = false; }
    ok('the key as it travels does not unlock the piece (a download tool that copies it gets noise)', !rawKeyWorks);
    r = await req('GET', base + 'k/0', {});
    ok('without the sign-in cookie: 401', r.s === 401);
    r = await req('GET', base + 'k/0', ravi);
    ok('another student cannot use this pass', r.s === 403);
    r = await req('GET', base + 's/0.ts', ravi);
    ok('...not even for the locked pieces', r.s === 403);
    // pacing: the bucket starts with 4 s (one piece), refills 2 s a second, holds 8 s
    r = await req('GET', base + 'k/1', meena);
    ok('keys only as fast as watching: the next key right away is refused', r.s === 429 && r.h['retry-after'] === '2', r.d);
    r = await req('GET', base + 'k/0', meena);
    ok('a key already given is free (seeking back works)', r.s === 200);
    await sleep(2100);
    r = await req('GET', base + 'k/1', meena);
    ok('after 2 s of watching the next key comes', r.s === 200);
    // one screen at a time
    r = await req('POST', '/api/video/clip/pass', meena); const p2 = r.j;
    r = await req('GET', base + 'ping', meena);
    ok('one screen at a time: the old screen\'s ping hears it (409)', r.s === 409);
    r = await req('GET', base + 'k/0', meena);
    ok('one screen at a time: a new pass ends the old one (409)', r.s === 409 && /another screen/.test(r.j.error), r.d);
    // a download tool: asks for every key at once; after 8 refusals the pass ends and the account gets a strike
    const base2 = p2.playlist.replace('index.m3u8', '');
    const codes = []; for (let n = 0; n < 10; n++) codes.push((await req('GET', base2 + 'k/' + (n ? 2 : 1), meena)).s);
    ok('grabbing keys fast: refused, then the pass is ended', codes[0] === 200 && codes.slice(1).every(c => c === 429), codes.join(' '));
    r = await req('GET', base2 + 'k/0', meena);
    ok('...and stays ended, with the reason', r.s === 429 && r.j && r.j.ended === 'fast');
    ok('...and the server notes who did it', /\[video\] download-blocked meena\.s@gmail\.com/.test(log), log.slice(-400));
    // expiry after 3 idle seconds (10 minutes on the real site)
    r = await req('POST', '/api/video/clip/pass', ravi); const p3 = r.j;
    await sleep(3200);
    r = await req('GET', p3.playlist, ravi);
    ok('an idle pass expires (410, the player renews it)', r.s === 410 && r.j.renew === true, r.d);
    // three strikes: videos pause on the account for an hour
    for (let s = 0; s < 2; s++) {
      const q = (await req('POST', '/api/video/clip/pass', meena)).j, b3 = q.playlist.replace('index.m3u8', '');
      for (let n = 0; n < 10; n++) await req('GET', b3 + 'k/' + (n ? 2 : 1), meena);
    }
    r = await req('POST', '/api/video/clip/pass', meena);
    ok('three download attempts: no more passes for this account for an hour', r.s === 429 && /an hour/.test(r.j.error), r.d);
    r = await req('POST', '/api/video/clip/pass', ravi);
    ok('...other students are not affected', r.s === 200);
    // nothing is a plain file
    for (const p of ['/media/clip/meta.json', '/media/clip/0.seg', '/clip/0.seg', '/api/video/clip/meta.json'])
      ok('not reachable as a file: ' + p, (await req('GET', p, ravi)).s >= 400);
    r = await req('GET', '/videos/demo/', {});
    ok('the demo page is there with the player and its scripts', r.s === 200 && /data-pfv="demo"/.test(r.d) && /\/assets\/video-player\.js/.test(r.d) && /\/assets\/hls\.light\.min\.js/.test(r.d));
  } catch (e) { ok('no crash', false, e.stack); }
  finally { srv.kill(); gsrv.close(); try { fs.unlinkSync(dataFile); } catch (e) {} fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(`\n${pass} passed, ${failc} failed`);
  process.exit(failc ? 1 : 0);
})();
