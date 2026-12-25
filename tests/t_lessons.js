// Every course lesson written in content/<course>/<id>.md, checked the way a student will use it:
//  - the file has its front matter and all eight sections, its lesson exists in site/courses.json, its circuit is valid;
//  - the program in "The code" builds on the compile server (the same one the simulator uses);
//  - its test (front matter "test:") passes on the simulator's chip model (LPC1768, or the STM32F103 for the stm32 course; pins as P1.18 or PA5),
//    with no warning of something real silicon would do wrong.
// A lesson whose front matter says "tested: <date>" must have code and a test, and pass. "starter: yes" marks a lab's starting code (unused helpers and variables may warn). SHOW=1 prints what each lesson sent on UART0. Run one lesson:  node tests/t_lessons.js lpc1768-1-3
// Test steps, split by ";":
//   run 500ms | run 2000000          let the program run (milliseconds at the CPU clock of the moment, or CPU cycles)
//   press P1.22 | release P1.22       a button of the circuit (btn: pressed = LOW, btnup: pressed = HIGH)
//   set P1.22 0                       hold an input pin LOW or HIGH;  analog 5 2048: AD0.5 reads 2048 (0 to 4095)
//   source 1 50000                    the source resistance behind ADC channel 1 is 50 kOhm (Blue Pill: it charges the sample capacitor)
//   temp 60                           the chip's temperature is 60 C (Blue Pill: what the ADC temperature sensor, channel 16, measures)
//   ntc 30                            the circuit's NTC module is at 30 C (its ADC channel reads what the page's module would give)
//   type "AB\r"                       the Serial Monitor sends these characters to UART0 (9600 baud: about 1.1 ms each)
//   key 5 | key none                  hold a key of the circuit's 4x4 keypad (1 2 3 A / 4 5 6 B / 7 8 9 C / * 0 # D), or let go
//   mpu az 0.5                        set what the circuit's MPU-6050 senses: ax ay az (g), gx gy gz (deg/s), temp (C)
//   lux 250                           set the light the circuit's BH1750 sees (lux)
//   mcp 0 1.65                        set the voltage on an input of the circuit's MCP3008 (channel, volts; VREF is 3.3 V)
//   reset                             a power-on reset of the chip: the program starts again, the I2C modules keep their state (EEPROM contents)
//   mark                              start counting edges and terminal text again
//   expect high P1.18 | expect low P1.18 | expect input P1.22
//   expect toggles P1.18 >= 4         changes of an output since the last mark (also = and <=)
//   expect period P1.18 500ms 10%     time from one rising edge to the next, averaged since the last mark
//   expect bits P2.0 8 = 0x3F         the outputs P2.0 to P2.7 read as a number (P2.0 is bit 0)
//   expect uart0 "Hello"              UART0 sent this text since the last mark (on the Blue Pill: USART1; "expect serial" says the same)
//   expect duty P2.0 25 1            a PWM output's duty cycle in % (here 25 % within 1 %)
//   expect cclk 100MHz
//   expect reg 0x4002C004 & 0x300000 = 0x200000    a register (or memory) read as the CPU would, with an optional mask
//   expect hc595 = 0xA5               what the circuit's 74HC595 shows on its outputs Q0 (bit 0) to Q7
//   expect warning "HardFault: "      the chip model gave a message with this text (a fault the lesson causes on purpose); it is not counted as a mistake
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
// chip messages that report an expected event, not a mistake: a lesson may cause them on purpose (the page still shows them)
const EVENTS = [/^The watchdog timed out and reset the chip/];
const ADCCH = { 'P0.23': 0, 'P0.24': 1, 'P0.25': 2, 'P0.26': 3, 'P1.30': 4, 'P1.31': 5, 'P0.3': 6, 'P0.2': 7,   // AD0.0 to AD0.7
  PA0: 0, PA1: 1, PA2: 2, PA3: 3, PA4: 4, PA5: 5, PA6: 6, PA7: 7, PB0: 8, PB1: 9 };                    // Blue Pill: ADC12_IN0 to IN9
const root = path.join(__dirname, '..'), PORT = 3950 + Math.floor(Math.random() * 40);
const SEC = require('../admin/sections.js'), CIRCUIT = require('../admin/circuit.js'), { codeOf } = require('../tools/build-site.js');
const HTML = process.env.PF_HTML || path.join(root, 'public/simulator/index.html');
const { LPC1768, CM3 } = new Function(fs.readFileSync(HTML, 'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1] + ';return {LPC1768, CM3}')();   // CM3: the STM32F103 (Blue Pill)
let P = 0, F = 0; const ok = (n, c, d) => { if (c) { P++; console.log('PASS ' + n); } else { F++; console.log('FAIL ' + n + (d !== undefined ? ' -> ' + String(d).slice(0, 400) : '')); } };
const post = body => new Promise((res, rej) => { const b = JSON.stringify(body), r = http.request({ port: PORT, path: '/api/compile', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(JSON.parse(d))); }); r.on('error', rej); r.end(b); });
const COURSES = JSON.parse(fs.readFileSync(path.join(root, 'site/courses.json'), 'utf8')).courses;
const lessonOf = id => { for (const c of COURSES) for (const p of c.parts || []) for (const m of p.modules) for (const L of m.lessons) if (L.id === id) return { c, m, L }; return null; };
const pinKey = s => { const k = CIRCUIT.pinKey(s); if (!k) throw new Error('bad pin ' + s); return k.split('.').map(Number); };   // P1.18 -> [1, 18], PA5 -> [0, 5]

// I2C devices a lesson circuit can hold, answering as the simulator's own models do (the register framework regDev in src/parts/i2c-bus.js
// and the device files in src/parts). Time t is in seconds of simulated time.
const I2CDEV = {
  mpu6050: () => {                                                  // src/parts/mpu6050.js
    const d = { at: { ax: 0, ay: 0, az: 1, gx: 0, gy: 0, gz: 0, temp: 25 } };
    const reset = () => { d.r = new Uint8Array(256); d.r[0x6B] = 0x40; d.r[0x75] = 0x68; d.wake = -1; };
    reset();
    const snap = t => {
      const r = d.r; if (r[0x6B] & 0x40) return;                     // asleep: the data registers keep what they had
      const la = [16384, 8192, 4096, 2048][(r[0x1C] >> 3) & 3], lg = [131, 65.5, 32.8, 16.4][(r[0x1B] >> 3) & 3], w = t - d.wake, A = d.at;
      const put = (a, v) => { v = Math.max(-32768, Math.min(32767, Math.round(v))); r[a] = (v >> 8) & 255; r[a + 1] = v & 255; };
      const aok = w >= 0.02, gok = w >= 0.035;                       // the accelerometer needs 20 ms after wake-up, the gyro 35 ms
      put(0x3B, aok ? A.ax * la : 0); put(0x3D, aok ? A.ay * la : 0); put(0x3F, aok ? A.az * la : 0);
      put(0x41, (r[0x6B] & 8) ? 0 : (A.temp - 36.53) * 340);
      put(0x43, gok ? A.gx * lg : 0); put(0x45, gok ? A.gy * lg : 0); put(0x47, gok ? A.gz * lg : 0);
    };
    d.rreg = (a, t) => { snap(t); if (a === 0x3A) { const v = d.r[0x3A]; d.r[0x3A] = 0; return v; } return d.r[a]; };
    d.wreg = (a, v, t) => {
      const r = d.r; if ((a >= 0x3B && a <= 0x48) || a === 0x75 || a === 0x3A || a === 0x68) return;   // read-only registers
      if (a === 0x6B) { if (v & 0x80) { reset(); return; } const was = r[0x6B] & 0x40; r[a] = v; if (was && !(v & 0x40)) d.wake = t; if (!was && (v & 0x40)) d.wake = -1; return; }
      r[a] = v;
    };
    return d;
  },
  ds3231: () => {                                                   // src/parts/rtc.js (24-hour mode): the clock runs with simulated time from
    // 2000-01-01 00:00:00 with OSF set (a module that lost power; the page starts at the real time, also with OSF set); 25.00 C in 0x11 / 0x12
    const d = { r: new Uint8Array(32), f: { y: 2000, mo: 1, dt: 1, h: 0, m: 0, s: 0 }, t0: 0, dow: 7 }; d.r[0x0E] = 0x1C; d.r[0x0F] = 0x88;
    const bcd = v => (((v / 10) | 0) << 4) | (v % 10), un = v => (v >> 4) * 10 + (v & 15), cl = (v, a, b) => Math.max(a, Math.min(b, v));
    const msOf = f => Date.UTC(f.y, f.mo - 1, f.dt, f.h, f.m, f.s), dayN = f => Math.floor(Date.UTC(f.y, f.mo - 1, f.dt) / 864e5);
    const get = t => { if (t - d.t0 < 1) return d.f; const e = Math.floor(t - d.t0), o = dayN(d.f), x = new Date(msOf(d.f) + e * 1000);
      const f = { y: x.getUTCFullYear(), mo: x.getUTCMonth() + 1, dt: x.getUTCDate(), h: x.getUTCHours(), m: x.getUTCMinutes(), s: x.getUTCSeconds() };
      d.dow = ((d.dow - 1 + (dayN(f) - o)) % 7 + 7) % 7 + 1; d.f = f; d.t0 += e; return f; };
    d.rreg = (a, t) => { a &= 0x1F; if (a < 7) { const f = get(t); return [bcd(f.s), bcd(f.m), bcd(f.h), d.dow, bcd(f.dt), bcd(f.mo), bcd(f.y % 100)][a]; }
      return a === 0x11 ? 25 : a === 0x12 ? 0 : d.r[a]; };
    d.wreg = (a, v, t) => { a &= 0x1F;
      if (a < 7) { const f = get(t); switch (a) { case 0: f.s = cl(un(v & 0x7F), 0, 59); d.t0 = t; break; case 1: f.m = cl(un(v & 0x7F), 0, 59); break;
        case 2: f.h = cl(un(v & 0x3F), 0, 23); break; case 3: d.dow = (v & 7) || 1; break; case 4: f.dt = cl(un(v & 0x3F), 1, 31); break;
        case 5: f.mo = cl(un(v & 0x1F), 1, 12); break; default: f.y = 2000 + un(v); } return; }
      if (a === 0x0F) { d.r[0x0F] = (d.r[0x0F] & ~0x8B) | (v & 0x08) | (d.r[0x0F] & v & 0x83); return; }   // OSF and the alarm flags: write 0 to clear
      if (a !== 0x11 && a !== 0x12) d.r[a] = v; };
    return d;
  },
  at24c32: () => {                                                  // src/parts/at24.js (eeStart / eeWrite / eeRead / eeStop): 4096 bytes, 32-byte pages, 5 ms write cycle
    const size = 4096, page = 32, mem = new Array(size).fill(0xFF), e = { ptr: 0, awLeft: 0, buf: [], mode: '', busy: 0, pg: 0, off: 0, addr: 0 };
    return {
      mem,
      start: (rw, t) => { if (t < e.busy) return false; e.mode = rw ? 'r' : 'w'; e.awLeft = rw ? 0 : 2; e.buf = []; if (!rw) e.addr = 0; return true; },   // busy writing: no ACK
      write: b => { if (e.awLeft > 0) { e.addr = (e.addr << 8) | b; if (--e.awLeft === 0) { e.ptr = e.addr % size; e.pg = e.ptr - e.ptr % page; e.off = e.ptr % page; } return true; } e.buf.push(b); return true; },
      read: () => { const v = mem[e.ptr]; e.ptr = (e.ptr + 1) % size; return v; },
      stop: t => { if (e.mode === 'w' && e.awLeft === 0 && e.buf.length) { e.buf.forEach((b, i) => { mem[e.pg + ((e.off + i) % page)] = b; }); e.ptr = e.pg + ((e.off + e.buf.length) % page); e.busy = t + 0.005; } e.mode = ''; e.buf = []; },
    };
  },
  bh1750: () => {                                                   // src/parts/bh1750.js
    const d = { at: { lux: 100 } }, st = { on: false, mt: 69, raw: 0, meas: null, rd: 0 }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const tm = low => (low ? 0.016 : 0.12) * (st.mt / 69);
    const step = t => { if (st.meas && t >= st.meas.end) { const k = st.meas.h2 ? 2.4 : 1.2; st.raw = clamp(Math.round(d.at.lux * k * (st.mt / 69)), 0, 65535); if (st.meas.once) { st.meas = null; st.on = false; } else st.meas = { end: t + tm(st.meas.low), h2: st.meas.h2, low: st.meas.low, once: false }; } };
    d.start = (rw, t) => { step(t); st.rd = 0; return true; };
    d.write = (b, t) => {
      step(t);
      if (b === 0x00) { st.on = false; st.meas = null; return true; } if (b === 0x01) { st.on = true; return true; } if (b === 0x07) { if (st.on) st.raw = 0; return true; }
      if ((b & 0xF8) === 0x40) { st.mt = clamp((st.mt & 0x1F) | ((b & 7) << 5), 31, 254); return true; } if ((b & 0xE0) === 0x60) { st.mt = clamp((st.mt & 0xE0) | (b & 0x1F), 31, 254); return true; }
      const once = (b & 0xF0) === 0x20, cont = (b & 0xF0) === 0x10, m = b & 0x0F;
      if ((once || cont) && (m === 0 || m === 1 || m === 3)) { st.on = true; const low = m === 3; st.meas = { end: t + tm(low), h2: m === 1, low, once }; return true; }
      return false;
    };
    d.read = t => { step(t); const v = st.rd === 0 ? (st.raw >> 8) & 255 : st.raw & 255; st.rd++; return v; };
    d.stop = () => {};
    return d;
  },
};
// SPI parts, answering as the simulator's models do (src/parts/spi-parts.js: 74HC595, MCP3008). A frame reaches a part when its chip select (if it has one)
// is LOW and the SPI mode is one it supports; here it takes effect at once rather than at the end of the frame, which a program cannot tell apart.
const SPIDEV = {
  hc595: d => Object.assign(d, { sr: 0, q: 0, modes: [0, 3],
    reply: o => d.miso ? (((d.sr << o.bits) | o.out) >>> 8) & ((1 << o.bits) - 1) : null,   // QH: the old contents leave first
    recv: (w, o) => { for (let i = o.bits - 1; i >= 0; i--) d.sr = ((d.sr << 1) | ((w >> i) & 1)) & 255; },
    onLatch: () => { d.q = d.sr; } }),                                          // RCLK rising: the outputs take the shift register
  mcp3008: d => {
    const fresh = () => ({ n: 0, st: -1, cfg: 0, code: 0 });
    const code = cfg => { const v = c => d.v[c] || 0, ch = cfg & 7; let x; if (cfg & 8) x = v(ch); else { const pr = ch >> 1, hi = ch & 1 ? 2 * pr : 2 * pr + 1, pl = ch & 1 ? 2 * pr + 1 : 2 * pr; x = v(pl) - v(hi); } return Math.max(0, Math.min(1023, Math.floor(x / 3.3 * 1024))); };
    const step = (s, bit) => { const n = s.n++; if (s.st < 0) { if (bit) s.st = n; return 'z'; } const k = n - s.st;
      if (k >= 1 && k <= 4) { s.cfg = (s.cfg << 1) | bit; if (k === 4) s.code = code(s.cfg); return 'z'; } if (k === 5) return 'z';
      if (k >= 7 && k <= 16) return (s.code >> (16 - k)) & 1; if (k >= 17 && k <= 25) return (s.code >> (k - 16)) & 1; return 0; };
    return Object.assign(d, { v: { 0: 1.65 }, s: null, armed: false, modes: [0, 3],
      csOn: () => { d.s = fresh(); d.armed = true; }, csOff: () => { d.s = null; },
      reply: o => { if (!d.armed) return null; const s = Object.assign({}, d.s || fresh()); let w = 0; for (let i = o.bits - 1; i >= 0; i--) { let b = step(s, (o.out >> i) & 1); if (b === 'z') b = 1; w = (w << 1) | b; } return w >>> 0; },
      recv: (w, o) => { if (!d.armed) return; if (!d.s) d.s = fresh(); for (let i = o.bits - 1; i >= 0; i--) step(d.s, (w >> i) & 1); } });
  },
};
const SSPOF = { '0.15': 0, '1.20': 0, '0.7': 1, '1.31': 1 };                    // which SSP an SCK pin belongs to
const SPIOF = { '0.5': 0, '1.3': 0, '1.13': 1 };                                 // Blue Pill: SPI1 (PA5, remapped PB3), SPI2 (PB13)
// the pins of each LPC1768 I2C block (SDA, SCL), for a button that holds a bus line LOW
const I2CPINS = [['0.27', '0.28'], ['0.0', '0.1', '0.19', '0.20'], ['0.10', '0.11']];
const I2CPINS_BP = [['1.7', '1.6', '1.9', '1.8'], ['1.11', '1.10']];                // Blue Pill: I2C1 (PB7 / PB6, remapped PB9 / PB8), I2C2

function simulate(bin, script, circuit, board = 'lpc1768') {
  const BP = board === 'bluepill', I2CP = BP ? I2CPINS_BP : I2CPINS, SCKOF = BP ? SPIOF : SSPOF;
  const st = {}, edges = {}, diag = [], btn = CIRCUIT.buttons(circuit), devs = CIRCUIT.i2cDevices(circuit).map(d => Object.assign(I2CDEV[d.type](), d));
  let cur = null, tOff = 0;
  const spis = CIRCUIT.spiDevices(circuit).map(d => SPIDEV[d.type](Object.assign({}, d)));
  const lvlOf = k => { const o = st[k]; if (o && o.mode === 3) return o.odr ? 1 : 0; if (o && o.af && k in afv) return afv[k]; if (k in inputs) return inputs[k]; return 1; };   // a pin that is not an output: its pull-up (the reset state); an alternate-function pin: what its peripheral drives (a timer, the SPI's NSS)
  const pulled = new Set(devs.flatMap(d => I2CP[d.bus] || []));
  let uart = '', inputs = {}, an = {}, M, key = null; const duty = {}, afv = {}, ares = {}; let dieT = 25;   // afv: the level a timer drives on an alternate-function pin
  // a keypad joins its row and column wires while a key is held: a pin reads what the other side drives, or its own pull resistor
  const kp = (String(circuit || '').match(/(?:^|;)\s*kp\s+(P\d\.\d+|P[A-C]\d+)\s+(P\d\.\d+|P[A-C]\d+)/i) || []).slice(1);
  const KEYS = ['123A', '456B', '789C', '*0#D'], near = (p, k) => { const [a, b] = pinKey(p); return a + '.' + (b + k); };
  const keyPair = () => { if (!key || !kp.length) return null; for (let r = 0; r < 4; r++) { const c = KEYS[r].indexOf(key); if (c >= 0) return [near(kp[0], r), near(kp[1], c)]; } return null; };
  const host = {
    gpio: (p, i, q) => {
      // an output: the LPC1768 says mode 3; the STM32 any MODE above 0 with a GPIO (not alternate-function) CNF
      const k = p + '.' + i, prev = st[k], was = lvlOf(k); const af = BP && q.mode > 0 && q.cnf >= 2; q = { mode: (BP ? q.mode > 0 && q.cnf < 2 : q.mode === 3) ? 3 : 0, odr: q.odr }; st[k] = { mode: q.mode, odr: q.odr, af }; if (q.mode === 3 && (!prev || prev.mode !== 3 || prev.odr !== q.odr)) (edges[k] = edges[k] || []).push({ v: q.odr, cy: M ? M.cy : 0 });
      const now = lvlOf(k); if (now === was) return;
      for (const d of spis) { if (d.cs === k) { if (now === 0 && d.csOn) d.csOn(); if (now === 1 && d.csOff) d.csOff(); } if (d.latch === k && now === 1 && d.onLatch) d.onLatch(); }
    },
    spiXfer: (k, o) => {
      if (o.frf !== 0) return undefined;
      let rx = null;
      for (const d of spis) {
        if (SCKOF[d.sck] !== k) continue;
        if (d.cs && lvlOf(d.cs) !== 0) continue;                                // not selected
        if (!d.modes.includes((o.cpol << 1) | o.cpha)) continue;               // a mode the part does not support: it ignores the frame
        const r = d.reply(o); if (r !== null && r !== undefined) rx = rx === null ? r : (rx & r);   // several parts on MISO: wired-AND
        d.recv(o.out & ((1 << o.bits) - 1), o);
      }
      return rx === null ? undefined : rx;
    },
    readPin: (p, i, cnf, odr) => {
      const k = p + '.' + i; if (k in inputs) return inputs[k];
      if (pulled.has(k)) return 1;                                              // an I2C line: the modules' pull-up resistors hold it HIGH
      const kk = keyPair(); if (kk && kk.includes(k)) { const o = st[kk[0] === k ? kk[1] : kk[0]]; if (o && o.mode === 3) return o.odr; }
      return cnf === 2 ? odr : 0;
    },
    serial: (k, c) => { if (k === 0) uart += String.fromCharCode(c); }, uartTx: () => {},
    pwm: (p, i, d) => { duty[p + '.' + i] = d; },                                   // a PWM output's duty (0 to 1), null when off
    pwmEdge: (p, i, v) => { const k = p + '.' + i, e = edges[k] || (edges[k] = []), was = lvlOf(k); afv[k] = v; if (!e.length || e[e.length - 1].v !== v) e.push({ v, cy: M ? M.cy : 0 });
      const now = lvlOf(k); if (now !== was) for (const d of spis) if (d.cs === k) { if (now === 0 && d.csOn) d.csOn(); if (now === 1 && d.csOff) d.csOff(); } },   // an SPI's NSS output (SSOE) selecting a part
    diag: (m, note) => { if (!note && !EVENTS.some(r => r.test(m))) diag.push(m); }, analog: ch => an[ch] || 0, analogR: ch => ch in ares ? ares[ch] : 0, dieTemp: () => dieT,
    // a register device: after a write address, the first byte is the register pointer; reads and further writes go on from it
    // (a device with its own start / write / read / stop, such as the EEPROM, handles the bytes itself)
    i2c: (k, op, x) => {
      const t = tOff + M.cy / clk();                                       // seconds since the test began (a reset restarts the cycle count)
      if (op === 'addr') {
        if (cur && cur.stop) cur.stop(t);                                       // a repeated START ends what the last device was doing
        cur = devs.find(d => d.bus === k && d.addr === (x >> 1)) || null;
        if (cur && cur.start && cur.start(x & 1, t) === false) cur = null;      // busy (an EEPROM in its write cycle): no ACK
        if (cur) cur.fresh = !(x & 1); return !!cur;
      }
      if (!cur) return op === 'read' ? 0xFF : false;
      if (op === 'write') { if (cur.write) return cur.write(x & 255, t) !== false; if (cur.fresh) { cur.fresh = false; cur.ptr = x & 255; return true; } cur.wreg(cur.ptr, x & 255, t); cur.ptr = (cur.ptr + 1) & 255; return true; }
      if (op === 'read') { if (cur.read) return cur.read(t) & 255; const v = cur.rreg(cur.ptr, t); cur.ptr = (cur.ptr + 1) & 255; return v & 255; }
      if (op === 'stop') { if (cur.stop) cur.stop(t); cur = null; }
    },
    i2cLow: k => (I2CP[k] || []).some(p => inputs[p] === 0),               // a button holds SDA or SCL LOW: START waits
  };
  M = BP ? new CM3(host) : new LPC1768(host); M.load(bin, BP ? 0x08000000 : 0); M.reset(); M.setPin();   // the page samples the inputs from the start (fwTick calls setPin all the time), so a first edge is seen
  const clk = () => M.cclk ? M.cclk() : M.sysclk();   // the CPU clock of the moment
  let markCy = 0, markU = 0;
  const run = n => { const end = M.cy + n; while (M.cy < end && !M.halted) M.step(); };
  const out = [];
  for (const raw of String(script || '').split(';').map(s => s.trim()).filter(Boolean)) {
    const w = raw.split(/\s+/);
    if (M.halted) { out.push({ ok: false, t: raw, why: 'the program stopped: ' + M.halted }); break; }
    if (w[0] === 'run') { const m = w[1].match(/^(\d+(?:\.\d+)?)(ms)?$/); run(m[2] ? Math.round(+m[1] * clk() / 1000) : +m[1]); continue; }
    if (w[0] === 'press' || w[0] === 'release') { const P_ = w[1].toUpperCase(), lvl = btn[P_]; if (lvl === undefined) throw new Error(raw + ': no button on that pin in the circuit'); const [p, i] = pinKey(P_); if (w[0] === 'press') inputs[p + '.' + i] = lvl; else delete inputs[p + '.' + i]; M.setPin(); continue; }
    if (w[0] === 'set') { const [p, i] = pinKey(w[1]); inputs[p + '.' + i] = +w[2] ? 1 : 0; M.setPin(); continue; }
    if (w[0] === 'analog') { an[+w[1]] = +w[2]; continue; }
    if (w[0] === 'source') { ares[+w[1]] = +w[2]; continue; }   // the source resistance (ohms) behind an ADC channel (Blue Pill)
    if (w[0] === 'temp') { dieT = +w[1]; continue; }            // the chip's temperature in C (Blue Pill: the ADC temperature sensor, channel 16)
    if (w[0] === 'ntc') {   // the NTC module's temperature: OUT = 3.3 V x R / (R + 10k), R = 10k x e^(3950 (1/T - 1/298.15)), as the page's part
      const d = CIRCUIT.analogParts(circuit).find(x => x.type === 'ntc'); if (!d) throw new Error(raw + ': the circuit has no NTC module');
      const ch = ADCCH[d.pin]; if (ch === undefined) throw new Error(raw + ': the NTC module is not on an ADC pin');
      const R = 10000 * Math.exp(3950 * (1 / (parseFloat(w[1]) + 273.15) - 1 / 298.15)); an[ch] = Math.max(0, Math.min(4095, Math.round(4095 * R / (R + 10000)))); ares[ch] = 10000 * R / (10000 + R); continue;   // and its output resistance, as the page's module (src/parts/sensors.js rs)
    }
    if (w[0] === 'key') { if (!kp.length) throw new Error(raw + ': the circuit has no keypad'); key = w[1] === 'none' ? null : w[1].toUpperCase(); if (key && !KEYS.join('').includes(key)) throw new Error(raw + ': no such key'); M.setPin(); continue; }
    if (w[0] === 'type') { const txt = JSON.parse(raw.slice(raw.indexOf('"'))); for (const ch of txt) { M.rxByte(0, ch.charCodeAt(0)); run(Math.round(0.0011 * clk())); } continue; }
    if (w[0] === 'mpu') { const d = devs.find(x => x.type === 'mpu6050'); if (!d) throw new Error(raw + ': the circuit has no MPU-6050'); if (!(w[1] in d.at)) throw new Error(raw + ': no such input (ax ay az gx gy gz temp)'); d.at[w[1]] = parseFloat(w[2]); continue; }
    if (w[0] === 'lux') { const d = devs.find(x => x.type === 'bh1750'); if (!d) throw new Error(raw + ': the circuit has no BH1750'); d.at.lux = parseFloat(w[1]); continue; }
    if (w[0] === 'mcp') { const d = spis.find(x => x.type === 'mcp3008'); if (!d) throw new Error(raw + ': the circuit has no MCP3008'); d.v[+w[1]] = parseFloat(w[2]); continue; }
    if (w[0] === 'reset') { tOff += M.cy / clk(); M.reset(); for (const k in edges) edges[k].length = 0; M.setPin(); markCy = 0; continue; }   // the cycle count restarts: edges of the last power cycle are dropped
    if (w[0] === 'mark') { markCy = M.cy; markU = uart.length; continue; }
    if (w[0] !== 'expect') throw new Error('unknown test step: ' + raw);
    const what = w[1], since = k => (edges[k] || []).filter(e => e.cy >= markCy);
    let good = false, got = '';
    if (what === 'high' || what === 'low' || what === 'input') {
      const [p, i] = pinKey(w[2]), s = st[p + '.' + i];
      const k = p + '.' + i, drv = s && s.af && k in afv;   // an alternate-function output: the level its peripheral (a timer) drives
      got = !s ? 'never set up (an input with its pull-up)' : s.mode === 3 ? (s.odr ? 'HIGH' : 'LOW') : drv ? (afv[k] ? 'HIGH (driven by its timer)' : 'LOW (driven by its timer)') : 'an input';
      good = what === 'input' ? (!s || (s.mode !== 3 && !drv)) : drv ? afv[k] === (what === 'high' ? 1 : 0) : s && s.mode === 3 && s.odr === (what === 'high' ? 1 : 0);
    } else if (what === 'toggles') {
      const [p, i] = pinKey(w[2]), n = since(p + '.' + i).length, v = +w[4]; got = n + ' changes';
      good = w[3] === '>=' ? n >= v : w[3] === '<=' ? n <= v : n === v;
    } else if (what === 'period') {
      const [p, i] = pinKey(w[2]), r = since(p + '.' + i).filter(e => e.v === 1), want = parseFloat(w[3]) / 1000, tol = parseFloat(w[4] || '10') / 100;
      if (r.length < 3) got = r.length + ' rising edges';
      else { const per = (r[r.length - 1].cy - r[0].cy) / (r.length - 1) / clk(); got = (per * 1000).toFixed(2) + ' ms'; good = Math.abs(per - want) <= want * tol; }
    } else if (what === 'bits') {
      const [p, i] = pinKey(w[2]), n = +w[3]; let v = 0;
      for (let k = 0; k < n; k++) { const s = st[p + '.' + (i + k)]; if (s && s.mode === 3 && s.odr) v |= 1 << k; }
      got = '0x' + v.toString(16).toUpperCase(); good = v === Number(w[5]);
    } else if (what === 'uart0' || what === 'serial') {
      const want = JSON.parse(raw.slice(raw.indexOf('"'))); got = JSON.stringify(uart.slice(markU).slice(-120)); good = uart.slice(markU).includes(want);
    } else if (what === 'duty') {
      const [p, i] = pinKey(w[2]), d = duty[p + '.' + i], want = parseFloat(w[3]) / 100, tol = parseFloat(w[4] || '1') / 100;
      got = d == null ? 'no PWM on the pin' : (d * 100).toFixed(2) + '%'; good = d != null && Math.abs(d - want) <= tol;
    } else if (what === 'reg') {
      const addr = Number(w[2]), masked = w[3] === '&', mask = masked ? Number(w[4]) : 0xFFFFFFFF, want = Number(w[masked ? 6 : 4]);
      const v = (M.rd(addr, 4) & mask) >>> 0; got = '0x' + v.toString(16).toUpperCase(); good = v === (want >>> 0);
    } else if (what === 'hc595') {
      const d = spis.find(x => x.type === 'hc595'); if (!d) throw new Error(raw + ': the circuit has no 74HC595');
      got = '0x' + d.q.toString(16).toUpperCase().padStart(2, '0'); good = d.q === Number(w[3]);
    } else if (what === 'warning') {   // a chip message the lesson causes on purpose (the crash a fault lesson studies): it must appear, and it is then not counted as a mistake
      const want = JSON.parse(raw.slice(raw.indexOf('"'))), hit = diag.filter(m => m.includes(want));
      got = hit.length ? hit[0].slice(0, 160) : 'no such message' + (diag.length ? ' (got: ' + diag[0].slice(0, 120) + ')' : '');
      good = hit.length > 0; for (const m of hit) diag.splice(diag.indexOf(m), 1);
    } else if (what === 'cclk') {
      const want = parseFloat(w[2]) * (/mhz/i.test(w[2]) ? 1e6 : 1); got = clk() / 1e6 + ' MHz'; good = clk() === want;
    } else throw new Error('unknown check: ' + raw);
    out.push({ ok: good, t: raw, why: got });
  }
  if (process.env.SHOW) console.log('  uart0: ' + JSON.stringify(uart.slice(0, 600)) + (diag.length ? '\n  diag: ' + diag.join(' | ') : ''));
  if (M.halted) out.push({ ok: false, t: 'the program keeps running', why: M.halted });
  out.push({ ok: !diag.length, t: 'no warning from the chip model', why: diag.join(' | ') });
  return out;
}

(async () => {
  const dir = path.join(root, 'content'), only = process.argv[2];   // content/reference holds the Reference articles (tests/t_reference.js), not lessons
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(c => c !== 'reference').flatMap(c => fs.statSync(path.join(dir, c)).isDirectory() ? fs.readdirSync(path.join(dir, c)).filter(f => f.endsWith('.md')).map(f => path.join(dir, c, f)) : []) : [];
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
      ok(T + `it is a full lesson (${words} words)`, words >= 1200, words);   // the detailed template: every lesson so far is 1380 words or more
      const html = require('../tools/build-site.js').articleHtml(sorted.sections);
      ok(T + 'it has no raw HTML and its links are safe', !/<script|javascript:/i.test(html) && !/&lt;\/?(div|span|b|i|br|p)&gt;/.test(html));
      const tryLink = (sorted.sections.try.match(/\]\(([^)]+)\)/) || [])[1] || '';
      ok(T + '"Try it" has an Open in simulator button for this lesson or its lab', tryLink === '/simulator/?lesson=' + id || tryLink === '/simulator/?problem=' + where.L.problem, tryLink);
      let circuitOk = true; try { if (meta.circuit) CIRCUIT.parse(meta.circuit, where && where.c.slug.startsWith('stm32') ? 'bluepill' : 'lpc1768'); } catch (e) { circuitOk = e.message; }
      ok(T + 'its circuit is valid', circuitOk === true, circuitOk);
      const code = codeOf(sorted.sections);
      if (!code) { ok(T + 'a lesson without code is not marked tested', !meta.tested); continue; }
      const r = await post({ code, opt: 'Os', target: where && where.c.slug.startsWith('stm32') ? 'stm32f103' : 'lpc1768' });
      // a starting point for a lab ("starter: yes") may warn that a helper or a prepared variable is not used yet; nothing else
      const warns = (r.log || '').split('\n').filter(l => /warning/.test(l) && !(meta.starter && /-Wunused-(function|variable)/.test(l)));
      ok(T + 'its code builds with no errors and no warnings', r.ok && !warns.length, r.log);
      if (!r.ok) continue;
      if (!meta.test) { ok(T + 'code without a test is not marked tested', !meta.tested); continue; }
      let res;
      try { res = simulate(Buffer.from(r.bin, 'base64'), meta.test, meta.circuit, where.c.slug.startsWith('stm32') ? 'bluepill' : 'lpc1768'); } catch (e) { ok(T + 'its test runs', false, e.message); continue; }
      const bad = res.filter(x => !x.ok);
      ok(T + `its test passes in the simulator (${res.length} checks)`, !bad.length, bad.map(x => x.t + ' => ' + x.why).join(' | '));
      ok(T + '"tested:" is set once the test passes', !!meta.tested);
    }
  } finally { srv.kill(); }
  console.log(`${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
})();
