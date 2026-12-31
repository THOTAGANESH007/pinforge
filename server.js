'use strict';
/* PinForge server: serves the simulator and compiles C for the STM32F103 (Blue Pill), the LPC1768 and the STM32F411RE (NUCLEO-F411RE: Cortex-M4F, hard float) with arm-none-eabi-gcc
   ({target: "stm32f103" | "lpc1768" | "stm32f411"}).
   One npm dependency: pg, for the admin's database (admin/). Compiling untrusted code: see validate() and the README security notes. */
const http = require('http'), fs = require('fs'), fsp = require('fs/promises'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFile } = require('child_process');

const PORT = +process.env.PORT || 3000;
const ADMIN_ON = process.env.PF_ADMIN !== 'off';   // the admin (/admin) and the site it keeps up to date; PF_ADMIN=off runs the plain server
const OPEN_COMPILE = process.env.PF_OPEN_COMPILE === '1';   // tests and your own computer: build without signing in
const PUB = path.join(__dirname, 'public'), TC = path.join(__dirname, 'toolchain');
const TMO = +process.env.COMPILE_TIMEOUT || 40000;
const MAX_SRC = 32 * 1024, MAX_BUSY = 2, RATE = +process.env.RATE || 20; // compiles per minute per IP
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.c': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const ASM_OK = new Set(['wfi', 'wfe', 'nop', 'sev', 'cpsid i', 'cpsie i', 'dmb', 'dsb', 'isb', 'bkpt', 'bkpt 0', 'svc 0', 'svc #0',
  // the CMSIS core helpers in toolchain/lpc17xx.h (__get_PRIMASK, __set_CONTROL, __LDREXW...): one instruction each, registers only
  'cpsid f', 'cpsie f', 'clrex', 'nop.w', 'mrs %0, primask', 'msr primask, %0', 'mrs %0, basepri', 'msr basepri, %0', 'msr basepri_max, %0', 'mrs %0, faultmask',
  'msr faultmask, %0', 'mrs %0, control', 'msr control, %0 isb', 'mrs %0, psp', 'msr psp, %0', 'mrs %0, msp', 'msr msp, %0', 'mrs %0, ipsr', 'ldrex %0, [%1]', 'strex %0, %2, [%1]',
  // the usual HardFault entry (Blue Pill lesson 14.3): pass the stacked frame (MSP or PSP) to a C function named hardfault_report
  'tst lr, #4 ite eq mrseq r0, msp mrsne r0, psp b hardfault_report']);
// the Cortex-M4 helpers of toolchain/stm32f4.h: FPSCR and the DSP / SIMD intrinsics (registers only, one instruction each)
const ASM_M4 = [/^vmrs %0, fpscr$/, /^vmsr fpscr, %0$/, /^(s|q|sh|u|uq|uh)(add8|sub8|add16|sub16|asx|sax) %0, %1, %2$/,
  /^(usad8|qadd|qsub|sel|smuad|smuadx|smusd|smusdx|uxtab16|sxtab16) %0, %1, %2$/, /^(usada8|smlad|smladx|smlsd|smlsdx|smmla) %0, %1, %2, %3$/,
  /^(smlald|smlaldx|smlsld|smlsldx) %0, %1, %2, %3$/, /^(uxtb16|sxtb16) %0, %1$/, /^(ssat16|usat16) %0, %1, %2$/];
// SVC, BKPT and UDF with a small immediate number
const ASM_NUM = /^(svc|bkpt|udf) #?\d{1,3}$/;

// Cheap checks on the raw text (the real include/asm checks run on the PREPROCESSED output below).
function validateRaw(code) {
  if (typeof code !== 'string' || !code.trim()) return 'No source code was sent.';
  if (code.length > MAX_SRC) return 'Source is too large (max 32 KB).';
  if (/\u0000/.test(code)) return 'Invalid characters in source.';
  if (/\b_Pragma\b|^[ \t]*#[ \t]*pragma\b/m.test(code)) return '#pragma is not allowed on the shared compile server.';
  if (/\/(dev|proc|sys|etc|root|home|var|usr|app)\//i.test(code)) return 'Absolute file paths are not allowed on the shared compile server.';
  return null;
}
// Runs on the output of `gcc -E`: comments are gone, macros are expanded, line splices are joined.
function validatePre(pre) {
  if (/^\s*#\s*pragma\b/m.test(pre)) return '#pragma is not allowed on the shared compile server.';
  if (/incbin|\.include|\.file\b|\.incbin/i.test(pre)) return 'This construct is not allowed on the shared compile server.';
  for (const m of pre.matchAll(/\b(__asm__|__asm|asm)\b/g)) {
    const rest = pre.slice(m.index + m[0].length);
    // the instruction text comes first; operands (: "=r"(x) : "r"(y) : "memory") may follow: they are C expressions, the assembler never sees them
    const mm = rest.match(/^\s*(?:volatile|__volatile__)?\s*\(\s*((?:"(?:[^"\\\n]|\\.)*"\s*)+)(:|\))/);
    if (!mm) return 'Inline assembly is limited to simple instructions: wfi, wfe, nop, sev, cpsid i, cpsie i, dmb, dsb, isb, bkpt, svc 0, and the CMSIS helpers of lpc17xx.h.';
    const text = [...mm[1].matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map(x => x[1]).join('').replace(/\\n|\\t/g, ' ').trim().replace(/\s+/g, ' ').toLowerCase();
    if (!ASM_OK.has(text) && !ASM_NUM.test(text) && !ASM_M4.some(r => r.test(text))) return 'Inline assembly "' + text.slice(0, 30) + '" is not on the allow list (wfi, wfe, nop, sev, cpsid i, cpsie i, dmb, dsb, isb, bkpt, svc n, and the CMSIS helpers of lpc17xx.h and stm32f4.h).';
  }
  return null;
}

const run = (cmd, args, opts) => new Promise(res => execFile(cmd, args, Object.assign({ timeout: 10000, maxBuffer: 1 << 20 }, opts), (err, stdout, stderr) => res({ err, stdout: String(stdout), stderr: String(stderr) })));

let gccVersion = null, GCCINC = '', LIM = [];
run('prlimit', ['--version']).then(r => { if (!r.err) LIM = ['prlimit', '--as=1610612736', '--cpu=40', '--fsize=4194304', '--']; console.log('prlimit:', LIM.length ? 'on' : 'unavailable'); });
run('arm-none-eabi-gcc', ['-print-file-name=include']).then(r => { GCCINC = path.resolve(r.stdout.trim()); });
run('arm-none-eabi-gcc', ['--version']).then(r => { gccVersion = r.err ? null : r.stdout.split('\n')[0]; console.log('gcc:', gccVersion || 'NOT FOUND'); });

let warmMs = null;
if (require.main === module) setTimeout(() => { const t0 = Date.now(); compile('#include <stdint.h>\nint main(void){for(;;);}\n', 'Os').then(r => { warmMs = Date.now() - t0; console.log('warm-up compile', r.ok ? 'ok in ' + warmMs + ' ms' : 'FAILED: ' + r.log); }); }, 1500);
let busy = 0; const hits = new Map();
function limited(ip) { const now = Date.now(), a = (hits.get(ip) || []).filter(t => now - t < 60000); a.push(now); hits.set(ip, a); if (hits.size > 5000) hits.clear(); return a.length > RATE; }

const lim = (cmd, args) => LIM.length ? [LIM[0], LIM.slice(1).concat([cmd], args)] : [cmd, args];
const TARGETS = {
  stm32f103: { startup: 'startup.c', ld: 'link.ld', flash: 65536, label: '64 KB' },
  lpc1768: { startup: 'lpc17xx_startup.c', ld: 'lpc17xx.ld', flash: 524288, label: '512 KB', checksum: true },
  stm32f411: { startup: 'startup_f411.c', ld: 'f411.ld', flash: 524288, label: '512 KB', cpu: ['-mcpu=cortex-m4', '-mfpu=fpv4-sp-d16', '-mfloat-abi=hard'] },
};
async function compile(code, opt, target) {
  const TG = TARGETS[target] || TARGETS.stm32f103;
  const bad = validateRaw(code); if (bad) return { ok: false, log: 'error: ' + bad };
  const O = ['O0', 'O1', 'O2', 'Os'].includes(opt) ? '-' + opt : '-Os';
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'pf-'));
  try {
    await fsp.writeFile(path.join(dir, 'main.c'), code);
    const env = { PATH: '/usr/bin:/bin', LANG: 'C', TMPDIR: dir };
    const why = (r, stage) => {
      const sig = r.err && (r.err.signal || ''), tail = (r.stderr || '').split('\n').filter(l => l && !/^\.+ /.test(l)).join(' ').slice(-300);
      return 'error: the ' + stage + ' step ' + (r.err && r.err.killed ? 'timed out' : 'failed') + ' (exit ' + (r.err && r.err.code) + ', signal ' + (sig || 'none') + ')' + (tail ? ' - ' + clean(tail) : '') + (r.err && r.err.killed ? ' - the free server is slow, try again.' : '');
    };
    const clean = s => s.split(dir + '/').join('').split(TC + '/').join('')
      .replace(/^\S*\/bin\/ld: (?:\S+\.o: )?/gm, 'linker: ').replace(/^(main\.c:\d+):\([^)]*\):/gm, '$1:').replace(/^collect2: error: ld returned \d+ exit status\n?/gm, '').trim();
    const inc = ['-nostdinc', '-isystem', GCCINC, '-I', TC, '-ffreestanding'];
    // 1) preprocess, and check which files were really included
    let [c, a] = lim('arm-none-eabi-gcc', ['-E', '-H', ...inc, 'main.c', '-o', 'pre.i']);
    const p1 = await run(c, a, { cwd: dir, env, timeout: TMO });
    const incs = [...p1.stderr.matchAll(/^\.+ (.+)$/gm)].map(m => path.resolve(m[1]));
    const okInc = f => f.startsWith(TC + path.sep) || f.startsWith(GCCINC + path.sep);
    if (incs.some(f => !okInc(f))) return { ok: false, log: 'error: only <stdint.h>, <stdbool.h>, <stddef.h>, "stm32f1.h", "stm32f10x.h", "stm32f4.h", "stm32f4xx.h" and "lpc17xx.h" can be included.' };
    const diag = s => clean(s.split('\n').filter(l => !/^\.+ /.test(l) && !/^Multiple include guards|^ \/|^Use '#pragma once'/.test(l)).join('\n'));
    if (p1.err) return { ok: false, log: diag(p1.stderr) || why(p1, 'preprocessing') };
    const pre = await fsp.readFile(path.join(dir, 'pre.i'), 'utf8');
    const bad2 = validatePre(pre); if (bad2) return { ok: false, log: 'error: ' + bad2 };
    // 2) compile exactly the text that was checked, link with our startup + linker script
    // -g: debug information for the debugger's C source level (it does not change the code gcc makes: checked on every example)
    [c, a] = lim('arm-none-eabi-gcc', [...(TG.cpu || ['-mcpu=cortex-m3']), '-mthumb', O, '-g', '-Wall', '-Wextra', '-fmax-errors=20', '-fno-diagnostics-color', '-nostdlib', '-ffreestanding', '-ffunction-sections', '-fdata-sections',
      '-T', path.join(TC, TG.ld), '-Wl,--gc-sections', path.join(TC, TG.startup), '-x', 'cpp-output', 'pre.i', '-o', 'out.elf', '-lgcc']);
    const r = await run(c, a, { cwd: dir, env, timeout: TMO });
    if (r.err) return { ok: false, log: clean(r.stderr) || why(r, 'compile/link') };
    const o = await run('arm-none-eabi-objcopy', ['-O', 'binary', 'out.elf', 'out.bin'], { cwd: dir, env });
    if (o.err) return { ok: false, log: clean(o.stderr) || why(o, 'objcopy') };
    let bin = await fsp.readFile(path.join(dir, 'out.bin'));
    if (bin.length > TG.flash) return { ok: false, log: 'error: program is larger than the ' + TG.label + ' Flash.' };
    if (TG.checksum) bin = require('./toolchain/lpc-checksum.js').patch(bin);   // the LPC boot ROM only starts code with a valid vector checksum
    const sz = await run('arm-none-eabi-size', ['out.elf'], { cwd: dir, env }); const p = sz.stdout.split('\n')[1] ? sz.stdout.split('\n')[1].trim().split(/\s+/).map(Number) : [];
    // the debug information alone (symbols and DWARF, no code): about 10 KB for an example
    const d = await run('arm-none-eabi-objcopy', ['--only-keep-debug', 'out.elf', 'out.dbg'], { cwd: dir, env });
    const dbg = d.err ? null : (await fsp.readFile(path.join(dir, 'out.dbg'))).toString('base64');
    return { ok: true, bin: bin.toString('base64'), size: bin.length, text: p[0], data: p[1], bss: p[2], log: clean(r.stderr), dbg };
  } finally { fsp.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

// ---------- the admin: a store (Neon PostgreSQL when DATABASE_URL is set, else a file), its API and the live website ----------
let admin = null, live = null, adminError = null, accounts = null;
const ADMIN_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; "
  + "frame-src https://www.youtube-nocookie.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
async function startAdmin() {
  try {
    const store = await require('./admin/store.js').open(process.env);
    await require('./admin/seed.js').seed(store, process.env, m => console.log('[admin] ' + m));
    const { LiveSite } = require('./admin/live-site.js'), BS = require('./tools/build-site.js');
    live = new LiveSite(store);
    const bye = () => { live.cleanup(); process.exit(0); };
    process.once('SIGTERM', bye); process.once('SIGINT', bye);
    const ex = BS.examplesIndex().filter(e => e.id !== 'blank').map(e => ({ id: e.id, title: e.title, board: e.board, parts: ((e.circuit || {}).parts || []).length }));
    accounts = require('./admin/accounts.js').createAccounts({ store, env: process.env, log: m => console.log('[accounts] ' + m) });
    admin = require('./admin/api.js').createAdmin({ store, site: live, compile: (code, opt, target) => compile(code, opt, target), examples: () => ex, shared: { list: () => accounts.sharedList(), hide: (id, h) => accounts.sharedHide(id, h) }, log: m => console.log('[admin] ' + m) });
    await live.render();
    console.log('[admin] ready, data in ' + (store.kind === 'postgres' ? 'PostgreSQL' : 'a file that is lost on every redeploy (set DATABASE_URL to keep it)'));
    console.log('[accounts] Google sign-in ' + (accounts.google ? 'on' : 'off (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET)') + ', email codes ' + (accounts.mail.on ? 'on' : 'off (set BREVO_API_KEY and MAIL_FROM)') + ', building code ' + (OPEN_COMPILE ? 'open to everyone (PF_OPEN_COMPILE=1)' : !accounts.canSignIn ? 'open to everyone (no way to sign in is set up yet)' : 'for signed-in students'));
  } catch (e) { adminError = e.message; console.error('[admin] could not start: ' + (e.stack || e.message)); }
}
if (ADMIN_ON && require.main === module) startAdmin();

// protected videos (admin/video.js): made once the accounts are up (or at once when the server runs without them)
let video = null;
function videoApi() {
  if (!video && (accounts || !ADMIN_ON || adminError)) video = require('./admin/video.js').createVideo({ dir: process.env.PF_VIDEO_DIR || path.join(__dirname, 'media'),
    secret: process.env.PF_VIDEO_SECRET || '', accounts, log: m => console.log(m) });
  return video;
}

const send = (res, code, obj) => { const b = JSON.stringify(obj); res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); res.end(b); };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,POST' }); return res.end(); }
    if (url.pathname === '/api/health') return send(res, 200, { ok: !!gccVersion, gcc: gccVersion, warm_ms: warmMs, timeout_ms: TMO, admin: admin ? 'ready' : adminError ? 'failed' : ADMIN_ON ? 'starting' : 'off' });
    if (url.pathname === '/api/compile' && req.method === 'POST') {
      // students build code once signed in (guests read the lessons); while the accounts are not running, building stays open
      if (accounts && accounts.canSignIn && !OPEN_COMPILE && !(await accounts.user(req))) return send(res, 401, { ok: false, signin: true, log: 'error: sign in to build your code.' });
      const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
      if (limited(ip)) return send(res, 429, { ok: false, log: 'error: too many builds, wait a minute and try again.' });
      if (busy >= MAX_BUSY) return send(res, 429, { ok: false, log: 'error: compiler is busy, try again in a few seconds.' });
      let body = ''; let tooBig = false;
      req.on('data', c => { body += c; if (body.length > MAX_SRC * 2) { tooBig = true; req.destroy(); } });
      await new Promise(r => req.on('end', r).on('close', r));
      if (tooBig) return send(res, 413, { ok: false, log: 'error: request too large.' });
      let j; try { j = JSON.parse(body); } catch (e) { return send(res, 400, { ok: false, log: 'error: bad request.' }); }
      if (!gccVersion) return send(res, 503, { ok: false, log: 'error: the compiler is not installed on this server.' });
      busy++; try { return send(res, 200, await compile(j.code, j.opt, j.target)); } finally { busy--; }
    }
    // student accounts and their saved progress (admin/accounts.js)
    if (url.pathname.startsWith('/api/account/')) {
      if (!accounts) return send(res, 503, { ok: false, error: adminError ? 'Accounts are not available right now.' : 'Starting up. Try again in a few seconds.' });
      return accounts.handle(req, res, url);
    }
    // the Contact page's form (admin/accounts.js): a message to the team
    if (url.pathname === '/api/contact') {
      if (!accounts) return send(res, 503, { ok: false, error: adminError ? 'Messages are not available right now.' : 'Starting up. Try again in a few seconds.' });
      return accounts.contact(req, res);
    }
    // projects students shared on the Community page (admin/accounts.js): public and read-only
    if (url.pathname === '/api/community' || url.pathname.startsWith('/api/community/')) {
      if (!accounts) return send(res, 503, { ok: false, error: adminError ? 'Community projects are not available right now.' : 'Starting up. Try again in a few seconds.' });
      return accounts.community(req, res, url);
    }
    // protected videos: passes, playlists, locked pieces and their keys
    if (url.pathname.startsWith('/api/video/')) {
      const v = videoApi(); if (!v) return send(res, 503, { ok: false, error: 'Starting up. Try again in a few seconds.' });
      return v.handle(req, res, url);
    }
    // the admin's API, behind a sign-in (admin/api.js)
    if (url.pathname.startsWith('/admin/api/') || url.pathname === '/admin/api') {
      if (!admin) return send(res, 503, { ok: false, error: adminError ? 'The admin could not start: ' + adminError : 'The admin is starting. Try again in a few seconds.' });
      return admin.handle(req, res, url);
    }
    // static files: the site as the admin last made it, then public/ (the simulator, and everything until the first render)
    let p = decodeURIComponent(url.pathname); if (p.endsWith('/')) p += 'index.html';
    const isAdmin = p === '/admin' || p.startsWith('/admin/');
    const roots = live && live.dir && !isAdmin ? [live.dir, PUB] : [PUB];
    let data = null, f = null;
    for (const root of roots) {
      f = path.normalize(path.join(root, p));
      if (!f.startsWith(root + path.sep) && f !== root) { res.writeHead(403); return res.end('Forbidden'); }
      data = await fsp.readFile(f).catch(() => null);
      if (data) break;
    }
    if (!data && !p.endsWith('/index.html') && !path.extname(p)) {
      // site pages live in folders: /courses -> /courses/ (keeps ?query)
      for (const root of roots) {
        const idx = await fsp.stat(path.join(root, p, 'index.html')).catch(() => null);
        if (idx) { res.writeHead(301, { Location: url.pathname + '/' + url.search }); return res.end(); }
      }
    }
    if (!data) { res.writeHead(404); return res.end('Not found'); }
    // a page the browser already has is not sent again: 'no-cache' makes it ask, the ETag lets it get a short 304 instead of the file
    const tag = 'W/"' + crypto.createHash('sha1').update(data).digest('base64').slice(0, 16) + '"';
    const head = { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', ETag: tag };
    if (!isAdmin && req.headers['if-none-match'] === tag) { delete head['Content-Type']; res.writeHead(304, head); return res.end(); }
    if (isAdmin) Object.assign(head, { 'Cache-Control': 'no-store', 'Content-Security-Policy': ADMIN_CSP, 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
    res.writeHead(200, head); res.end(data);
  } catch (e) { try { send(res, 500, { ok: false, log: 'error: server error.' }); } catch (_) {} }
});
if (require.main === module) server.listen(PORT, () => console.log('PinForge listening on :' + PORT));

module.exports = { validatePre, validateRaw, compile, server };
