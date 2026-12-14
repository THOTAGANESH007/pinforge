// Every course lesson written in content/<course>/<id>.md, checked the way a student will use it:
//  - the file has its front matter and all eight sections, its lesson exists in site/courses.json, its circuit is valid;
//  - the program in "The code" builds on the compile server (the same one the simulator uses);
//  - its test (front matter "test:") passes on the simulator's LPC1768 model, with no warning of something real silicon would do wrong.
// A lesson whose front matter says "tested: <date>" must have code and a test, and pass. "starter: yes" marks a lab's starting code. SHOW=1 prints what each lesson sent on UART0. Run one lesson:  node tests/t_lessons.js lpc1768-1-3
// Test steps, split by ";":
//   run 500ms | run 2000000          let the program run (milliseconds at the CPU clock of the moment, or CPU cycles)
//   press P1.22 | release P1.22       a button of the circuit (btn: pressed = LOW, btnup: pressed = HIGH)
//   set P1.22 0                       hold an input pin LOW or HIGH;  analog 5 2048: AD0.5 reads 2048 (0 to 4095)
//   type "AB\r"                       the Serial Monitor sends these characters to UART0 (9600 baud: about 1.1 ms each)
//   key 5 | key none                  hold a key of the circuit's 4x4 keypad (1 2 3 A / 4 5 6 B / 7 8 9 C / * 0 # D), or let go
//   mark                              start counting edges and terminal text again
//   expect high P1.18 | expect low P1.18 | expect input P1.22
//   expect toggles P1.18 >= 4         changes of an output since the last mark (also = and <=)
//   expect period P1.18 500ms 10%     time from one rising edge to the next, averaged since the last mark
//   expect bits P2.0 8 = 0x3F         the outputs P2.0 to P2.7 read as a number (P2.0 is bit 0)
//   expect uart0 "Hello"              UART0 sent this text since the last mark
//   expect duty P2.0 25 1            a PWM output's duty cycle in % (here 25 % within 1 %)
//   expect cclk 100MHz
//   expect reg 0x4002C004 & 0x300000 = 0x200000    a register (or memory) read as the CPU would, with an optional mask
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const root = path.join(__dirname, '..'), PORT = 3950 + Math.floor(Math.random() * 40);
const SEC = require('../admin/sections.js'), CIRCUIT = require('../admin/circuit.js'), { codeOf } = require('../tools/build-site.js');
const HTML = process.env.PF_HTML || path.join(root, 'public/simulator/index.html');
const { LPC1768 } = new Function(fs.readFileSync(HTML, 'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1] + ';return {LPC1768}')();
let P = 0, F = 0; const ok = (n, c, d) => { if (c) { P++; console.log('PASS ' + n); } else { F++; console.log('FAIL ' + n + (d !== undefined ? ' -> ' + String(d).slice(0, 400) : '')); } };
const post = body => new Promise((res, rej) => { const b = JSON.stringify(body), r = http.request({ port: PORT, path: '/api/compile', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(JSON.parse(d))); }); r.on('error', rej); r.end(b); });
const COURSES = JSON.parse(fs.readFileSync(path.join(root, 'site/courses.json'), 'utf8')).courses;
const lessonOf = id => { for (const c of COURSES) for (const p of c.parts || []) for (const m of p.modules) for (const L of m.lessons) if (L.id === id) return { c, m, L }; return null; };
const pinKey = s => { const m = String(s).toUpperCase().match(/^P(\d)\.(\d{1,2})$/); if (!m) throw new Error('bad pin ' + s); return [+m[1], +m[2]]; };

function simulate(bin, script, circuit) {
  const st = {}, edges = {}, diag = [], btn = CIRCUIT.buttons(circuit);
  let uart = '', inputs = {}, an = {}, M, key = null; const duty = {};
  // a keypad joins its row and column wires while a key is held: a pin reads what the other side drives, or its own pull resistor
  const kp = (String(circuit || '').match(/(?:^|;)\s*kp\s+(P\d\.\d+)\s+(P\d\.\d+)/i) || []).slice(1);
  const KEYS = ['123A', '456B', '789C', '*0#D'], near = (p, k) => { const [a, b] = pinKey(p); return a + '.' + (b + k); };
  const keyPair = () => { if (!key || !kp.length) return null; for (let r = 0; r < 4; r++) { const c = KEYS[r].indexOf(key); if (c >= 0) return [near(kp[0], r), near(kp[1], c)]; } return null; };
  const host = {
    gpio: (p, i, q) => { const k = p + '.' + i, prev = st[k]; st[k] = { mode: q.mode, odr: q.odr }; if (q.mode === 3 && (!prev || prev.mode !== 3 || prev.odr !== q.odr)) (edges[k] = edges[k] || []).push({ v: q.odr, cy: M ? M.cy : 0 }); },
    readPin: (p, i, cnf, odr) => {
      const k = p + '.' + i; if (k in inputs) return inputs[k];
      const kk = keyPair(); if (kk && kk.includes(k)) { const o = st[kk[0] === k ? kk[1] : kk[0]]; if (o && o.mode === 3) return o.odr; }
      return cnf === 2 ? odr : 0;
    },
    serial: (k, c) => { if (k === 0) uart += String.fromCharCode(c); }, uartTx: () => {},
    pwm: (p, i, d) => { duty[p + '.' + i] = d; },                                   // a PWM output's duty (0 to 1), null when off
    pwmEdge: (p, i, v) => { const k = p + '.' + i, e = edges[k] || (edges[k] = []); if (!e.length || e[e.length - 1].v !== v) e.push({ v, cy: M ? M.cy : 0 }); },
    diag: (m, note) => { if (!note) diag.push(m); }, analog: ch => an[ch] || 0,
  };
  M = new LPC1768(host); M.load(bin); M.reset();
  let markCy = 0, markU = 0;
  const run = n => { const end = M.cy + n; while (M.cy < end && !M.halted) M.step(); };
  const out = [];
  for (const raw of String(script || '').split(';').map(s => s.trim()).filter(Boolean)) {
    const w = raw.split(/\s+/);
    if (M.halted) { out.push({ ok: false, t: raw, why: 'the program stopped: ' + M.halted }); break; }
    if (w[0] === 'run') { const m = w[1].match(/^(\d+(?:\.\d+)?)(ms)?$/); run(m[2] ? Math.round(+m[1] * M.cclk() / 1000) : +m[1]); continue; }
    if (w[0] === 'press' || w[0] === 'release') { const P_ = w[1].toUpperCase(), lvl = btn[P_]; if (lvl === undefined) throw new Error(raw + ': no button on that pin in the circuit'); const [p, i] = pinKey(P_); if (w[0] === 'press') inputs[p + '.' + i] = lvl; else delete inputs[p + '.' + i]; M.setPin(); continue; }
    if (w[0] === 'set') { const [p, i] = pinKey(w[1]); inputs[p + '.' + i] = +w[2] ? 1 : 0; M.setPin(); continue; }
    if (w[0] === 'analog') { an[+w[1]] = +w[2]; continue; }
    if (w[0] === 'key') { if (!kp.length) throw new Error(raw + ': the circuit has no keypad'); key = w[1] === 'none' ? null : w[1].toUpperCase(); if (key && !KEYS.join('').includes(key)) throw new Error(raw + ': no such key'); M.setPin(); continue; }
    if (w[0] === 'type') { const txt = JSON.parse(raw.slice(raw.indexOf('"'))); for (const ch of txt) { M.rxByte(0, ch.charCodeAt(0)); run(Math.round(0.0011 * M.cclk())); } continue; }
    if (w[0] === 'mark') { markCy = M.cy; markU = uart.length; continue; }
    if (w[0] !== 'expect') throw new Error('unknown test step: ' + raw);
    const what = w[1], since = k => (edges[k] || []).filter(e => e.cy >= markCy);
    let good = false, got = '';
    if (what === 'high' || what === 'low' || what === 'input') {
      const [p, i] = pinKey(w[2]), s = st[p + '.' + i];
      got = !s ? 'never set up (an input with its pull-up)' : s.mode === 3 ? (s.odr ? 'HIGH' : 'LOW') : 'an input';
      good = what === 'input' ? (!s || s.mode !== 3) : s && s.mode === 3 && s.odr === (what === 'high' ? 1 : 0);
    } else if (what === 'toggles') {
      const [p, i] = pinKey(w[2]), n = since(p + '.' + i).length, v = +w[4]; got = n + ' changes';
      good = w[3] === '>=' ? n >= v : w[3] === '<=' ? n <= v : n === v;
    } else if (what === 'period') {
      const [p, i] = pinKey(w[2]), r = since(p + '.' + i).filter(e => e.v === 1), want = parseFloat(w[3]) / 1000, tol = parseFloat(w[4] || '10') / 100;
      if (r.length < 3) got = r.length + ' rising edges';
      else { const per = (r[r.length - 1].cy - r[0].cy) / (r.length - 1) / M.cclk(); got = (per * 1000).toFixed(2) + ' ms'; good = Math.abs(per - want) <= want * tol; }
    } else if (what === 'bits') {
      const [p, i] = pinKey(w[2]), n = +w[3]; let v = 0;
      for (let k = 0; k < n; k++) { const s = st[p + '.' + (i + k)]; if (s && s.mode === 3 && s.odr) v |= 1 << k; }
      got = '0x' + v.toString(16).toUpperCase(); good = v === Number(w[5]);
    } else if (what === 'uart0') {
      const want = JSON.parse(raw.slice(raw.indexOf('"'))); got = JSON.stringify(uart.slice(markU).slice(-120)); good = uart.slice(markU).includes(want);
    } else if (what === 'duty') {
      const [p, i] = pinKey(w[2]), d = duty[p + '.' + i], want = parseFloat(w[3]) / 100, tol = parseFloat(w[4] || '1') / 100;
      got = d == null ? 'no PWM on the pin' : (d * 100).toFixed(2) + '%'; good = d != null && Math.abs(d - want) <= tol;
    } else if (what === 'reg') {
      const addr = Number(w[2]), masked = w[3] === '&', mask = masked ? Number(w[4]) : 0xFFFFFFFF, want = Number(w[masked ? 6 : 4]);
      const v = (M.rd(addr, 4) & mask) >>> 0; got = '0x' + v.toString(16).toUpperCase(); good = v === (want >>> 0);
    } else if (what === 'cclk') {
      const want = parseFloat(w[2]) * (/mhz/i.test(w[2]) ? 1e6 : 1); got = M.cclk() / 1e6 + ' MHz'; good = M.cclk() === want;
    } else throw new Error('unknown check: ' + raw);
    out.push({ ok: good, t: raw, why: got });
  }
  if (process.env.SHOW) console.log('  uart0: ' + JSON.stringify(uart.slice(0, 600)) + (diag.length ? '\n  diag: ' + diag.join(' | ') : ''));
  if (M.halted) out.push({ ok: false, t: 'the program keeps running', why: M.halted });
  out.push({ ok: !diag.length, t: 'no warning from the chip model', why: diag.join(' | ') });
  return out;
}

(async () => {
  const dir = path.join(root, 'content'), only = process.argv[2];
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).flatMap(c => fs.statSync(path.join(dir, c)).isDirectory() ? fs.readdirSync(path.join(dir, c)).filter(f => f.endsWith('.md')).map(f => path.join(dir, c, f)) : []) : [];
  if (!files.length) { console.log('PASS lessons: no lesson files yet'); process.exit(0); }
  const srv = cp.spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), RATE: '100000', PF_ADMIN: 'off' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 80; i++) { try { await new Promise((r, j) => http.get({ port: PORT, path: '/api/health' }, x => { x.resume(); x.on('end', r); }).on('error', j)); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
    const seen = new Set();
    for (const f of files.sort()) {
      const { meta, body } = SEC.parseFile(fs.readFileSync(f, 'utf8')), id = meta.id || path.basename(f, '.md');
      if (only && id !== only) continue;
      const T = 'lesson ' + id + ': ', where = lessonOf(id), sorted = SEC.sortArticle(body);
      ok(T + 'its front matter names it and its lesson is in the course', meta.id === path.basename(f, '.md') && !!where && meta.course === where.c.slug && !seen.has(id), JSON.stringify(meta).slice(0, 200));
      seen.add(id);
      ok(T + 'it has all eight sections and nothing outside them', sorted.found.length === 8 && !sorted.notSorted.length, 'missing: ' + sorted.missing.join(', ') + (sorted.notSorted.length ? ' | not sorted: ' + sorted.notSorted[0].slice(0, 80) : ''));
      const words = SEC.KEYS.reduce((n, k) => n + SEC.words(sorted.sections[k]), 0);
      ok(T + `it is a full lesson (${words} words)`, words >= 350, words);
      const html = require('../tools/build-site.js').articleHtml(sorted.sections);
      ok(T + 'it has no raw HTML and its links are safe', !/<script|javascript:/i.test(html) && !/&lt;\/?(div|span|b|i|br|p)&gt;/.test(html));
      const tryLink = (sorted.sections.try.match(/\]\(([^)]+)\)/) || [])[1] || '';
      ok(T + '"Try it" has an Open in simulator button for this lesson or its lab', tryLink === '/simulator/?lesson=' + id || tryLink === '/simulator/?problem=' + where.L.problem, tryLink);
      let circuitOk = true; try { if (meta.circuit) CIRCUIT.parse(meta.circuit); } catch (e) { circuitOk = e.message; }
      ok(T + 'its circuit is valid', circuitOk === true, circuitOk);
      const code = codeOf(sorted.sections);
      if (!code) { ok(T + 'a lesson without code is not marked tested', !meta.tested); continue; }
      const r = await post({ code, opt: 'Os', target: where && where.c.slug.startsWith('stm32') ? 'stm32f103' : 'lpc1768' });
      // a starting point for a lab ("starter: yes") may warn that a helper is not used yet; nothing else
      const warns = (r.log || '').split('\n').filter(l => /warning/.test(l) && !(meta.starter && /-Wunused-function/.test(l)));
      ok(T + 'its code builds with no errors and no warnings', r.ok && !warns.length, r.log);
      if (!r.ok) continue;
      if (!meta.test) { ok(T + 'code without a test is not marked tested', !meta.tested); continue; }
      let res;
      try { res = simulate(Buffer.from(r.bin, 'base64'), meta.test, meta.circuit); } catch (e) { ok(T + 'its test runs', false, e.message); continue; }
      const bad = res.filter(x => !x.ok);
      ok(T + `its test passes in the simulator (${res.length} checks)`, !bad.length, bad.map(x => x.t + ' => ' + x.why).join(' | '));
      ok(T + '"tested:" is set once the test passes', !!meta.tested);
    }
  } finally { srv.kill(); }
  console.log(`${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
})();
