#!/usr/bin/env node
// Packs a video for the protected player: node tools/pack-video.js <file.mp4> <id> "<title>" [media-dir]
// It cuts the video into 4-second pieces (720p H.264, AAC if it has sound), locks every piece with a key of its own (AES-128), and writes
// media/<id>/<n>.seg plus meta.json. The video's own key goes into meta.json only sealed with PF_VIDEO_SECRET (the same secret the
// server has), so the files can sit in a public repository: without the secret they are noise. Needs ffmpeg.
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const V = require('../admin/video.js');

function pack(src, id, title, outRoot, secret) {
  if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(id)) throw new Error('id: small letters, digits and dashes');
  if (!secret || secret.length < 32) throw new Error('set PF_VIDEO_SECRET (at least 32 characters) to the same value as on the server');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pfv-'));
  try {
    const probe = cp.spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', src], { encoding: 'utf8' });
    const audio = !!(probe.stdout || '').trim();
    // keyframes every 4 s, so every piece starts cleanly
    const args = ['-v', 'error', '-y', '-i', src, '-vf', 'scale=-2:720', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p',
      '-force_key_frames', 'expr:gte(t,n_forced*4)', '-sc_threshold', '0'].concat(audio ? ['-c:a', 'aac', '-b:a', '128k', '-ac', '2'] : ['-an'])
      .concat(['-f', 'hls', '-hls_time', '4', '-hls_playlist_type', 'vod', '-hls_segment_filename', path.join(tmp, '%d.ts'), path.join(tmp, 'index.m3u8')]);
    const r = cp.spawnSync('ffmpeg', args, { encoding: 'utf8' });
    if (r.status !== 0) throw new Error('ffmpeg: ' + (r.stderr || r.error));
    const pl = fs.readFileSync(path.join(tmp, 'index.m3u8'), 'utf8').split('\n');
    const segs = []; for (let k = 0; k < pl.length; k++) { const mm = /^#EXTINF:([\d.]+)/.exec(pl[k]); if (mm) segs.push({ d: +(+mm[1]).toFixed(3), f: pl[k + 1].trim() }); }
    const out = path.join(outRoot, id); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
    const vk = crypto.randomBytes(32);
    segs.forEach((s, i) => fs.writeFileSync(path.join(out, i + '.seg'), V.lock(vk, i, fs.readFileSync(path.join(tmp, s.f)))));
    const meta = { id, title, made: new Date().toISOString(), audio, segs: segs.map(s => ({ d: s.d })), wrapped: V.wrap(secret, vk) };
    fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta, null, 1) + '\n');
    return meta;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
if (require.main === module) {
  const [src, id, title, dir] = process.argv.slice(2);
  if (!src || !id) { console.error('usage: node tools/pack-video.js <file.mp4> <id> "<title>" [media-dir]'); process.exit(1); }
  const m = pack(src, id, title || id, dir || path.join(__dirname, '..', 'media'), process.env.PF_VIDEO_SECRET);
  console.log(`packed ${id}: ${m.segs.length} pieces, ${m.segs.reduce((a, s) => a + s.d, 0).toFixed(1)} s${m.audio ? ', with sound' : ''}`);
}
module.exports = { pack };
