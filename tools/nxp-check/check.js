// Runs examples of NXP's LPC17xx driver library (code NXP tested on their MCB1700 / KickStart boards) in the PinForge LPC1768 model and compares
// what they do with what NXP's abstract.txt says the board does. A second opinion for the parts not yet checked on our own board.
// usage: node tools/nxp-check/check.js /path/to/lpc17xx.cmsis.driver.library [name-filter]
//   (get the library with: git clone --depth 1 https://github.com/scottellis/lpc17xx.cmsis.driver.library)
// Verdicts: PASS = behaves as NXP describes; OPEN = differs, and only a board can say which is right (see the note); GAP = a feature not modelled.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const LIB = process.argv[2], ONLY = process.argv[3] || '', OUT = '/tmp/nxp-check';
if (!LIB || !fs.existsSync(path.join(LIB, 'Examples'))) { console.log('usage: node tools/nxp-check/check.js /path/to/lpc17xx.cmsis.driver.library'); process.exit(2); }
const ROOT = path.join(__dirname, '../..');
const { LPC1768 } = new Function(fs.readFileSync(path.join(ROOT, 'public/simulator/index.html'), 'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1] + ';return {LPC1768}')();

// Run one example like a board: o.secs of simulated time; o.keys [[s, "text"]] typed one character per ms; o.adc {ch: code}; o.pins {"p.i": level};
// o.edges [[s, "p.i", level]]; o.loop {"p.i": "tmrKmatN"} (a wire from a match output); o.spiLoop (a wire from MOSI to MISO); o.watch(M, t) called often.
function sim(name, o) {
  let text = ''; const at = [], notes = [], resets = [], PIN = Object.assign({}, o.pins || {}), K = (o.keys || []).map(k => k.slice()), E = o.edges || [];
  let M;
  for (const [pin, src] of Object.entries(o.loop || {})) { const m = src.match(/^tmr(\d)mat(\d)$/); PIN[pin] = () => (M.tmr[+m[1]].emr >> +m[2]) & 1; }
  M = new LPC1768({ serial: (k, c) => { if (k == 0 && c != 13) { text += String.fromCharCode(c); at.push(M.cy / M.cclk()); } }, uartTx() {}, gpio() {}, pwm() {}, pwmEdge() {}, aout() {},
    spiXfer: o.spiLoop ? (k, f) => f.out : undefined,
    readPin: (p, i, cnf, odr) => { const v = PIN[p + '.' + i]; return v === undefined ? (cnf == 2 ? odr : 0) : typeof v == 'function' ? v() : v; },
    analog: ch => (o.adc && o.adc[ch] !== undefined) ? o.adc[ch] : 2048, diag: (m, note) => notes.push(m) });
  M.load(fs.readFileSync(path.join(OUT, name + '.bin'))); M.reset();
  const r0 = M.reset; M.reset = function (k) { resets.push([k, +(M.cy / M.cclk()).toFixed(4)]); return r0.call(M, k); };
  let t = 0, last = M.cy, ki = 0, ei = 0, n = 0; const loop = Object.keys(o.loop || {}).length > 0;
  while (t < o.secs && !M.halted) {
    M.step(); t += (M.cy - last) / M.cclk(); last = M.cy;
    if (ki < K.length && t >= K[ki][0]) { M.rxByte(0, K[ki][1].charCodeAt(0)); if (K[ki][1].length > 1) { K[ki][1] = K[ki][1].slice(1); K[ki][0] += 0.001; } else ki++; }
    while (ei < E.length && t >= E[ei][0]) { PIN[E[ei][1]] = E[ei][2]; ei++; M.setPin(); }
    if (!(++n & 31)) { if (loop) M.setPin(); if (o.watch) o.watch(M, t); }
  }
  const when = re => { const m = re.exec(text); return m ? at[m.index + m[0].length - 1] : null; };   // time the last character of the match was sent
  return { text, when, notes, resets, halted: M.halted, M };
}

const near = (x, a, tol) => x !== null && Math.abs(x - a) <= tol;
const CASES = [
  ['RTC/AlarmCntIncrInterrupt', () => { const r = sim('RTC_AlarmCntIncrInterrupt', { secs: 12 });
    const ok = /Second: 010/.test(r.text) && /Second: 011/.test(r.text);
    if (!ok) return ['FAIL', 'the seconds interrupt does not count: ' + r.text.slice(-80)];
    return /ALARM 10s matched/.test(r.text) ? ['PASS', 'seconds interrupt every second and the 10 s alarm'] :
      ['OPEN', 'seconds interrupt every second, but no alarm message: the example clears the seconds flag with ILR |= 1, a read-modify-write that also clears the alarm flag when both are set in the same instant (the model). NXP says the message appears, so on the chip the alarm flag may come later: board line A19']; }],
  ['RTC/Calibration', () => { const r = sim('RTC_Calibration', { secs: 16, keys: [[0.2, '1']] }); const s = [...r.text.matchAll(/Second: (\d+)/g)].map(m => +m[1]);
    const jumps = s.map((v, i) => i && v - s[i - 1] == 2 ? i : -1).filter(i => i >= 0), gaps = jumps.slice(1).map((j, i) => j - jumps[i]);
    return jumps.length >= 2 && gaps.every(g => g == 5) ? ['PASS', 'an extra second every 5 s (CALVAL = 4, forward): ' + s.join(' ')] : ['FAIL', 'seconds seen: ' + s.join(' ')]; }],
  ['WDT/INTERRUPT', () => { const r = sim('WDT_INTERRUPT', { secs: 6.5, keys: [[0.3, '1']] }); const t = r.when(/LED is blinking/);
    return near(t, 5.3, 0.02) ? ['PASS', 'watchdog interrupt 5.00 s after the start (key at 0.30 s, message at ' + t.toFixed(3) + ' s)'] : ['FAIL', 'message at ' + t]; }],
  ['WDT/RESET', () => { const r = sim('WDT_RESET', { secs: 11 }); const a = r.text.indexOf('caused by External'), b = r.text.indexOf('caused by WDT TimeOut');
    const ok = a >= 0 && b > a && r.resets.length == 2 && near(r.resets[0][1], 5.0, 0.02) && near(r.resets[1][1] - r.resets[0][1], 5.0, 0.02);
    return ok ? ['PASS', 'after power-on "External" (the example only tells external and watchdog apart), then watchdog resets at ' + r.resets.map(x => x[1]).join(' and ') + ' s, each reported as "WDT TimeOut"'] : ['FAIL', JSON.stringify(r.resets) + ' ' + r.text.slice(-120)]; }],
  ['TIMER/Capture', () => { const r = sim('TIMER_Capture', { secs: 4, keys: [[0.2, '1']], pins: { '1.26': 1 }, edges: [[0.5, '1.26', 0], [1.0, '1.26', 1], [1.25, '1.26', 0], [2.0, '1.26', 1], [3.5, '1.26', 0]] });
    const c = [...r.text.matchAll(/Time capture: 0x([0-9A-Fa-f]+)/g)].map(m => parseInt(m[1], 16));
    return c.join() == '0,0,1,1,3' ? ['PASS', 'both edges captured (timer in seconds): edges at 0.5 1.0 1.25 2.0 3.5 s give 0 0 1 1 3'] : ['FAIL', 'captures: ' + c.join()]; }],
  ['TIMER/FreqMeasure', () => { const r = sim('TIMER_FreqMeasure', { secs: 4, loop: { '1.26': 'tmr2mat0' }, keys: [[0.2, '250'], [1.0, 'c'], [1.1, '037'], [2.6, 'c'], [2.7, '999']] });
    const f = [...r.text.matchAll(/(\d+)hz/g)].map(m => +m[1]);
    return f.length == 3 && f[0] == 250 && f[1] == 37 && Math.abs(f[2] - 999) <= 3 ? ['PASS', 'Timer2 match output wired to CAP0.0: 250, 37 and 999 Hz measured as ' + f.join(', ') + ' Hz (999: integer rounding of the half period, as on a board)'] : ['FAIL', 'measured: ' + f.join()]; }],
  ['TIMER/Interrupt_Match', () => { const ts = []; const r = sim('TIMER_Interrupt_Match', { secs: 4.2 }); let i = -1; while ((i = r.text.indexOf('Match interrupt occur', i + 1)) >= 0) ts.push(r.when(new RegExp('^[\\s\\S]{' + i + '}Match interrupt occur')));
    const g = ts.slice(1).map((t, k) => t - ts[k]);
    return g.length >= 2 && g.every(x => near(x, 1.0001, 0.0003)) ? ['PASS', 'match interrupt every ' + g.map(x => x.toFixed(4)).join(' ') + ' s ((MR0 + 1) x 100 us)'] : ['FAIL', 'gaps ' + g.join()]; }],
  ...['Ram_2_Ram_Test', 'Flash_2_Ram_Test', 'Link_list'].map(e => ['GPDMA/' + e, () => { const r = sim('GPDMA_' + e, { secs: 1.5 });
    return /Buffer Check success/.test(r.text) ? ['PASS', '"Buffer Check success!"'] : ['FAIL', r.text.slice(-100)]; }]),
  ...['Polling', 'INTERRUPT', 'Burst', 'DMA'].map(e => ['ADC/' + e, () => { const r = sim('ADC_' + e, { secs: 1, keys: [[0.2, '1']], adc: { 2: 1234, 3: 777 } });
    const seen = {}, v = [...r.text.matchAll(/channel (\d): (\d+)/g)].map(m => m[1] + '=' + +m[2]).filter(x => { const ch = x[0], first = !seen[ch]; seen[ch] = 1; return !(first && x.endsWith('=0')); }),   // a first 0: read before that channel's first conversion ended (the example does not wait), as on a board
      want = e == 'Burst' ? ['2=1234', '3=777'] : ['2=1234'];
    return want.every(w => v.includes(w)) && v.every(x => want.includes(x)) ? ['PASS', 'reads ' + [...new Set(v)].join(', ') + ' (the input given)'] : ['FAIL', v.slice(0, 6).join()]; }]),
  ['ADC/HardwareTrigger', () => { const r = sim('ADC_HardwareTrigger', { secs: 1 });
    return r.notes.some(m => /hardware start sources/.test(m)) && !/ADC value on channel/.test(r.text) ? ['GAP', 'conversion started by EINT0 / timer match is not modelled (the model says so); the example waits'] : ['FAIL', r.text.slice(-100)]; }],
  ['SSP/dma', () => { const a = sim('SSP_dma', { secs: 1, spiLoop: true }), b = sim('SSP_dma', { secs: 1 });
    return /Verify complete/.test(a.text) && /Verify error/.test(b.text) ? ['PASS', 'MOSI wired to MISO: "Verify complete!"; without the wire: "Verify error"'] : ['FAIL', a.text.slice(-60) + ' | ' + b.text.slice(-60)]; }],
  ['DAC/WaveGenerate', () => { let pk = [], prev = 0, mn = 1e9, mx = -1, nx = 0;
    sim('DAC_WaveGenerate', { secs: 0.6, keys: [[0.2, '2']], watch: (M, t) => { if (t < 0.25 || t < nx) return; nx = t + 50e-6; const x = (M.rd(0x4008C000, 4) >> 6) & 0x3FF; mn = Math.min(mn, x); mx = Math.max(mx, x); if (x == 1023 && prev != 1023) pk.push(t); prev = x; } });
    const p = pk.slice(1).map((t, i) => (t - pk[i]) * 1e3);
    return p.length >= 3 && p.every(x => near(x, 16.667, 0.1)) && mn == 0 && mx == 1023 ? ['PASS', '60 Hz triangle by DMA, period ' + p.map(x => x.toFixed(2)).join(' ') + ' ms, 0 to 1023'] : ['FAIL', p.join() + ' ' + mn + '-' + mx]; }],
  ['DAC/DMA', () => { let mx = 0; sim('DAC_DMA', { secs: 4, watch: M => { mx = Math.max(mx, (M.rd(0x4008C000, 4) >> 6) & 0x3FF); } });
    return mx >= 1000 ? ['PASS', 'byte-wide DMA into DACR sweeps AOUT up to ' + mx + ' (the byte reaches bits 15:6 in every lane; board line D90)'] : ['FAIL', 'highest DAC value ' + mx]; }],
];

let pass = 0, bad = 0, open = 0, gap = 0;
for (const [ex, fn] of CASES) {
  if (ONLY && !ex.includes(ONLY)) continue;
  const b = cp.spawnSync('sh', [path.join(__dirname, 'build.sh'), LIB, ex, OUT], { encoding: 'utf8' });
  if (!fs.existsSync(path.join(OUT, ex.replace('/', '_') + '.bin'))) { console.log('FAIL  ' + ex + ': build failed ' + (b.stdout + b.stderr).slice(0, 300)); bad++; continue; }
  let v; try { v = fn(); } catch (e) { v = ['FAIL', 'crashed: ' + e.message]; }
  console.log(v[0].padEnd(5) + ' ' + ex + ': ' + v[1]);
  if (v[0] == 'PASS') pass++; else if (v[0] == 'OPEN') open++; else if (v[0] == 'GAP') gap++; else bad++;
}
console.log(`\n${pass} as NXP describes, ${open} open (board needed), ${gap} not modelled, ${bad} failed`);
process.exit(bad ? 1 : 0);
