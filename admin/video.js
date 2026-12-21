// Protected course videos (21 Dec 2026, the user: "users are not allowed to download videos").
//
// A video is cut into 4-second pieces (tools/pack-video.js) and every piece is locked (AES-128) with a key of its own. The pieces sit
// in media/<id>/ (never served as files) and the video's own key is stored there only in wrapped form, sealed with PF_VIDEO_SECRET.
// To watch, a signed-in student asks for a pass. The pass:
//   - belongs to that account and this browser session (the sign-in cookie must come with every request), and ends after 10 idle minutes;
//   - is the only one the account has: a new pass anywhere ends the old ones ("one screen at a time");
//   - unlocks keys only at about twice the speed of watching, with a short head start (a bucket of seconds), so a download tool that
//     asks for every piece at once is held back, then shut out and noted;
//   - hands keys out scrambled with a secret that only the page that asked for the pass knows.
// The page puts the student's email over the picture (site/video-player.js), so a screen recording shows whose account it came from.
'use strict';
const crypto = require('crypto'), fs = require('fs'), fsp = fs.promises, path = require('path');

const SEG_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s).digest();
// the key and IV of piece i, from the video's own 32-byte key
const segKey = (vk, i) => hmac(vk, 'key:' + i).subarray(0, 16);
const segIv = (vk, i) => hmac(vk, 'iv:' + i).subarray(0, 16);
// the wrapping of the video's key: AES-256-GCM with a key made from PF_VIDEO_SECRET
const wrapKey = secret => crypto.createHash('sha256').update('pinforge-video-wrap:' + secret).digest();
function wrap(secret, vk) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', wrapKey(secret), iv), ct = Buffer.concat([c.update(vk), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}
function unwrap(secret, s) {
  const b = Buffer.from(s, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', wrapKey(secret), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}
const lock = (vk, i, plain) => { const c = crypto.createCipheriv('aes-128-cbc', segKey(vk, i), segIv(vk, i)); return Buffer.concat([c.update(plain), c.final()]); };
// what the key request returns: the piece's key mixed with the pass's own secret (the page undoes it)
const scramble = (vk, passSecret, i) => { const k = segKey(vk, i), m = hmac(passSecret, 'k:' + i); return Buffer.from(k.map((x, j) => x ^ m[j])); };

function createVideo({ dir, secret, accounts, env = process.env, log = console.log }) {
  const IDLE = +(env.PF_VIDEO_IDLE_MS || 10 * 60 * 1000), LIFE = 4 * 3600 * 1000;
  const RATE = +(env.PF_VIDEO_RATE || 2), BUCKET = +(env.PF_VIDEO_BUCKET || 40), START = +(env.PF_VIDEO_START || 28), DENY_MAX = 8;
  const passes = new Map(), byUser = new Map(), strikes = new Map(), events = [], passesMade = new Map();
  const metas = new Map(), keys = new Map();
  const note = (kind, who, info) => { const e = { at: new Date().toISOString(), kind, who, info }; events.push(e); if (events.length > 300) events.shift(); log('[video] ' + kind + ' ' + who + (info ? ' ' + info : '')); };

  async function meta(id) {
    if (!SEG_RE.test(id)) return null;
    if (metas.has(id)) return metas.get(id);
    const m = await fsp.readFile(path.join(dir, id, 'meta.json'), 'utf8').then(JSON.parse).catch(() => null);
    if (m) { m.starts = []; let t = 0; for (const s of m.segs) { m.starts.push(t); t += s.d; } m.dur = t; metas.set(id, m); }
    return m;
  }
  function videoKey(m) {
    if (!keys.has(m.id)) keys.set(m.id, unwrap(secret, m.wrapped));
    return keys.get(m.id);
  }
  const ipOf = req => String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();
  const send = (res, code, o, extra) => { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff' }, extra || {})); res.end(JSON.stringify(o)); };
  const fail = (res, code, error, more) => send(res, code, Object.assign({ ok: false, error }, more || {}));
  const bytes = (res, type, b) => { res.writeHead(200, { 'Content-Type': type, 'Content-Length': b.length, 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' }); res.end(b); };
  // who is asking: the signed-in student (or, on a site where nobody can sign in, a guest)
  async function who(req) {
    if (accounts && accounts.canSignIn) { const u = await accounts.user(req); return u ? { key: u.key, email: u.email, sid: u.sid } : null; }
    return { key: 'guest:' + ipOf(req), email: 'preview', sid: 'guest' };
  }
  const short = k => crypto.createHash('sha256').update(String(k)).digest('hex').slice(0, 6).toUpperCase();
  function sweep() {
    const now = Date.now();
    for (const [id, p] of passes) if (now - p.seen > IDLE * 3 || now - p.made > LIFE * 2) passes.delete(id);
    for (const [k, s] of strikes) if (now - s.at > 24 * 3600 * 1000) strikes.delete(k);
  }
  const sweeper = setInterval(sweep, 60 * 1000); if (sweeper.unref) sweeper.unref();

  // the pass a request names, checked against the account that sends it
  async function passFor(req, res, id, pid) {
    const u = await who(req); if (!u) { fail(res, 401, 'Sign in to watch this video.', { signin: true }); return null; }
    const p = passes.get(pid);
    if (!p || p.video !== id) { fail(res, 403, 'This video link is not valid.'); return null; }
    if (p.user !== u.key || p.sid !== u.sid) { note('foreign-pass', u.email, 'pass of ' + p.email); fail(res, 403, 'This video link belongs to another account.'); return null; }
    const now = Date.now();
    if (p.ended) { fail(res, p.ended === 'other' ? 409 : 429, p.ended === 'other' ? 'This video started playing on another screen with your account.' : 'The video was stopped because it was being downloaded too fast.', { ended: p.ended }); return null; }
    if (now - p.seen > IDLE || now - p.made > LIFE) { passes.delete(pid); fail(res, 410, 'The video link expired. It renews by itself.', { renew: true }); return null; }
    p.seen = now; return p;
  }

  async function handle(req, res, url) {
    const parts = url.pathname.split('/').filter(Boolean);   // api video <id> ...
    const id = parts[2] || '';
    if (!secret) return fail(res, 503, 'Video protection is not set up on this server (PF_VIDEO_SECRET).');
    const m = await meta(id); if (!m) return fail(res, 404, 'No such video.');
    // POST /api/video/<id>/pass: a new pass (and the end of this account's other passes)
    if (parts.length === 4 && parts[3] === 'pass') {
      if (req.method !== 'POST') return fail(res, 405, 'Use POST.');
      if (req.headers['x-pf'] !== '1') return fail(res, 403, 'Bad request.');
      const u = await who(req); if (!u) return fail(res, 401, 'Sign in to watch this video.', { signin: true });
      const s = strikes.get(u.key);
      if (s && s.n >= 3 && Date.now() - s.at < 3600 * 1000) return fail(res, 429, 'Videos are paused on this account for an hour because they were being downloaded.');
      const made = (passesMade.get(u.key) || []).filter(t => Date.now() - t < 3600 * 1000); made.push(Date.now()); passesMade.set(u.key, made);
      if (made.length > 60) return fail(res, 429, 'Too many video starts. Wait a few minutes.');
      for (const pid of byUser.get(u.key) || []) { const o = passes.get(pid); if (o && !o.ended) { o.ended = 'other'; } }
      const pid = crypto.randomBytes(18).toString('base64url'), sec = crypto.randomBytes(32);
      passes.set(pid, { video: id, user: u.key, email: u.email, sid: u.sid, made: Date.now(), seen: Date.now(), sec, tokens: START, tokAt: Date.now(), got: new Set(), denied: [], ip: ipOf(req) });
      byUser.set(u.key, [pid]);
      return send(res, 200, { ok: true, title: m.title, dur: m.dur, playlist: `/api/video/${id}/${pid}/index.m3u8`, sec: sec.toString('base64'),
        mark: u.email + ' · ' + short(u.key), idle: IDLE });
    }
    if (parts.length < 5) return fail(res, 404, 'Not found.');
    const p = await passFor(req, res, id, parts[3]); if (!p) return;
    // the player says it is still playing (every 8 s): this is how a screen learns that the account started the video elsewhere
    if (parts.length === 5 && parts[4] === 'ping') return send(res, 200, { ok: true });
    // the playlist: one key per piece
    if (parts.length === 5 && parts[4] === 'index.m3u8') {
      const vk = videoKey(m), top = Math.ceil(Math.max(...m.segs.map(s => s.d)));
      let t = `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:${top}\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:VOD\n`;
      m.segs.forEach((s, i) => { t += `#EXT-X-KEY:METHOD=AES-128,URI="k/${i}",IV=0x${segIv(vk, i).toString('hex')}\n#EXTINF:${s.d.toFixed(3)},\ns/${i}.ts\n`; });
      return bytes(res, 'application/vnd.apple.mpegurl', Buffer.from(t + '#EXT-X-ENDLIST\n'));
    }
    const i = +String(parts[5] || '').replace(/\.ts$/, '');
    if (parts.length !== 6 || !Number.isInteger(i) || i < 0 || i >= m.segs.length) return fail(res, 404, 'Not found.');
    // a piece: still locked, so it is useless without its key
    if (parts[4] === 's') {
      const b = await fsp.readFile(path.join(dir, id, i + '.seg')).catch(() => null);
      return b ? bytes(res, 'video/mp2t', b) : fail(res, 404, 'Not found.');
    }
    // a piece's key: paced. Each new piece costs its length in seconds from a bucket that refills RATE seconds per second (watching at up to
    // 2x speed never runs it dry) and holds BUCKET seconds at most; a piece already unlocked on this pass is free (seeking back)
    if (parts[4] === 'k') {
      const now = Date.now();
      p.tokens = Math.min(BUCKET, p.tokens + (now - p.tokAt) / 1000 * RATE); p.tokAt = now;
      if (!p.got.has(i)) {
        const cost = m.segs[i].d;
        if (p.tokens < cost) {
          // a player that runs ahead waits and tries again a second or two later; a download tool keeps asking: 8 refusals within 20 s end the pass
          p.denied = (p.denied || []).filter(t => now - t < 20000); p.denied.push(now);
          if (p.denied.length >= DENY_MAX) {
            p.ended = 'fast';
            const s = strikes.get(p.user) || { n: 0, at: 0 }; s.n++; s.at = now; strikes.set(p.user, s);
            note('download-blocked', p.email, `video ${id}, ${p.got.size} of ${m.segs.length} pieces, strike ${s.n}, ip ${ipOf(req)}`);
            return fail(res, 429, 'The video was stopped because it was being downloaded too fast.', { ended: 'fast' });
          }
          return send(res, 429, { ok: false, error: 'Slow down.' }, { 'Retry-After': '2' });
        }
        p.tokens -= cost; p.got.add(i);
      }
      return bytes(res, 'application/octet-stream', scramble(videoKey(m), p.sec, i));
    }
    return fail(res, 404, 'Not found.');
  }
  return { handle, events: () => events.slice(), passes, meta, close: () => clearInterval(sweeper) };
}

module.exports = { createVideo, wrap, unwrap, lock, segKey, segIv, scramble };
