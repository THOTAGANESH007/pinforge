'use strict';
/* A lesson's circuit written in one line, for its "Open in simulator" button (the website writes /lessons/<id>.json, the simulator
   loads it with ?lesson=<id>) and for its test (tests/t_lessons.js). Parts are separated by ";":
     led P1.18 red      the pin, a 330 ohm resistor, the LED, GND  (about 4 mA from 3.3 V: what a GPIO pin is made for)
     bar P2.0 8         a LED bar graph: 8 LEDs on P2.0 to P2.7, each through its own 330 ohm resistor
     seg7 P2.0          a common-cathode 7-segment digit: segments a, b, c, d, e, f, g and dp on P2.0 to P2.7, each through 330 ohm
     btn P1.22          a pushbutton from the pin to GND (the pin's pull-up keeps it HIGH until the button is pressed)
     btnup P1.22        a pushbutton from the pin to 3.3 V (needs the pin's pull-down)
     pot P1.31          a potentiometer: 3.3 V, its wiper on the pin, GND
     kp P2.0 P2.4       a 4x4 keypad: rows on 4 pins from the first pin given, columns on 4 pins from the second
     dso P0.26 P1.18    an oscilloscope: channel 1 on the first pin, channel 2 on the second (if given), its GND on the board's GND
     motor P2.0 P0.0 P0.1  a DC motor on an L298N driver: ENA (speed, PWM) on the first pin, IN1 and IN2 (direction) on the next two;
                        the driver has its own 7.4 V supply and its GND joined to the board's
     mpu P0.10 P0.11    an MPU-6050 module (GY-521, with its own 4.7k pull-ups) on I2C: SDA on the first pin, SCL on the second, VCC on 3.3 V,
                        AD0 on GND (address 0x68; "mpu P0.10 P0.11 0x69" puts AD0 on 3.3 V). The pins must be an I2C pair: P0.27/P0.28 (I2C0),
                        P0.0/P0.1 or P0.19/P0.20 (I2C1), P0.10/P0.11 (I2C2)
     rtc P0.10 P0.11    a DS3231 RTC module (ZS-042, 4.7k pull-ups): the clock at 0x68 and its AT24C32 EEPROM at 0x57, VCC on 3.3 V
     lux P0.10 P0.11    a BH1750 light sensor module (GY-302, 10k pull-ups) at 0x23 (ADDR not connected), VCC on 3.3 V
                        I2C modules may share their two pins (they are one bus); a button may sit on an I2C pin too, to hold the line LOW on purpose.
     hc595 P0.15 P0.18 P0.6 [P0.17]   a 74HC595 shift register with 8 LEDs on Q0 to Q7 (each through 330 ohm): SRCLK on the first pin (SCK),
                        SER on the second (MOSI), RCLK (the latch) on the third (a GPIO pin), and QH on the fourth if given (MISO); OE on GND, SRCLR on 3.3 V
     mcp3008 P0.15 P0.18 P0.17 P0.16  an MCP3008 ADC on SPI: CLK (SCK), DIN (MOSI), DOUT (MISO), CS (a GPIO pin); VDD and VREF on 3.3 V,
                        and a potentiometer on CH0
                        SPI parts may share SCK, MOSI and MISO (one bus).
     ntc P1.30          an NTC temperature module (10k NTC, B = 3950, with a 10k resistor): OUT on the pin (an ADC input), VCC on 3.3 V;
                        OUT = 3.3 V x R / (R + 10k), half of 3.3 V at 25 C, lower when warmer
     relay P0.4         a relay module set to high-level trigger (IN HIGH = on), powered from a 5 V supply; its NO contact switches
                        a lamp (a yellow LED with 220 ohm) from the 5 V supply
     stepper P0.6       a 28BYJ-48 stepper on a ULN2003 board: IN1 to IN4 on the pin given and the next three, powered from a 5 V supply
   A colour may follow led, bar, seg7 and btn.
   The same parts work on the Blue Pill (parse(spec, 'bluepill')), with its pin names: "led PA5", "lux PB7 PB6" (SDA, SCL of I2C1). */
const LPC_PINS = new Set([
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30].map(n => 'P0.' + n),
  ...[0, 1, 4, 8, 9, 10, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31].map(n => 'P1.' + n),
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(n => 'P2.' + n), 'P3.25', 'P3.26', 'P4.28', 'P4.29']);
// the Blue Pill's header pins (src/ui/board-bluepill.js): PA0-PA12, PA15, PB0-PB15 but PB2 (BOOT1), PC13-PC15
const BP_PINS = new Set([...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15].map(n => 'PA' + n), ...[0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(n => 'PB' + n), 'PC13', 'PC14', 'PC15']);
// re / name: how a pin is written; x0: where the first part goes; RY / PY: the rows of resistors and parts (LPC1768: under the wide board,
// Blue Pill: to the right of the tall narrow one)
const BOARDS = {
  lpc1768: { pins: LPC_PINS, gnd: 'GND.3', v33: '3V3.3', re: /^P([0-4])\.(\d{1,2})$/, name: m => 'P' + m[1] + '.' + (+m[2]), x0: 80, RY: 380, PY: 480,
    i2cHelp: 'P0.27 P0.28, P0.0 P0.1, P0.19 P0.20 or P0.10 P0.11' },
  bluepill: { pins: BP_PINS, gnd: 'GND.3', v33: '3V3.2', re: /^P([A-C])(\d{1,2})$/, name: m => 'P' + m[1] + (+m[2]), x0: 300, RY: 120, PY: 220,
    i2cHelp: 'PB7 PB6 (I2C1), PB9 PB8 (I2C1 remapped) or PB11 PB10 (I2C2)' } };
const boardOf = p => /^P[A-C]/i.test(String(p || '')) ? 'bluepill' : 'lpc1768';
const COLORS = ['red', 'green', 'yellow', 'blue', 'orange', 'white', 'purple'];

function parse(spec, board = 'lpc1768') {
  const B = BOARDS[board]; if (!B) throw new Error('No circuits for the board "' + board + '" yet.');
  const { RY, PY } = B, BNAME = board === 'bluepill' ? 'Blue Pill' : board.toUpperCase();
  const parts = [], wires = [], used = new Map(), count = {};
  const id = t => t + (count[t] = (count[t] || 0) + 1);
  const pin = (s, why) => {
    const m = String(s || '').toUpperCase().match(B.re), p = m && B.name(m);
    if (!p || !B.pins.has(p)) throw new Error(`"${s}" is not a pin of the ${BNAME} board.`);
    if (used.has(p)) {
      const was = used.get(p), bus = x => /^the I2C bus/.test(x), spi = x => /^the SPI bus/.test(x);
      if (spi(was) && was === why) return p;                         // SPI parts share SCK, MOSI and MISO
      if (bus(was) && (bus(why) || why === 'a button')) return p;   // modules share the bus; a button may short a bus line on purpose
      if (was === 'a button' && bus(why)) { used.set(p, why); return p; }
      throw new Error(`${p} is used twice (${was} and ${why}).`);
    }
    used.set(p, why); return p;
  };
  // the two pins of an I2C module: they must be an I2C pair, and every module on them is on the same bus
  const i2cPair = (a, b_, what) => {
    const sda = pin(a, 'the I2C bus SDA'), scl = pin(b_, 'the I2C bus SCL'), bus = i2cBus(sda, scl);
    if (bus < 0) throw new Error(`${sda} and ${scl} are not an I2C pair (SDA, SCL) for the ${what}: use ${B.i2cHelp}.`);
    return { sda, scl };
  };
  const probe = s => { const m = String(s || '').toUpperCase().match(B.re), p = m && B.name(m); if (!p || !B.pins.has(p)) throw new Error(`"${s}" is not a pin of the ${BNAME} board.`); return p; };
  const next = (p, k) => { const m = p.match(B.re); return B.name([0, m[1], +m[2] + k]); };
  const run = (first, n, why) => { const p0 = pin(first, why); const out = [p0]; for (let k = 1; k < n; k++) out.push(pin(next(p0, k), why)); return out; };
  const B_ = p => `${board}:${p}`, GND = B_(B.gnd), V33 = B_(B.v33);
  let x = B.x0;
  const slot = w => { const at = x; x += w; return at; };
  // a resistor standing upright above the part, from the board pin down to the part's input
  const resistor = (p, to, rx) => { const r = id('res'); parts.push({ id: r, type: 'res', x: rx, y: RY, rot: 1, attrs: { value: '330' } }); wires.push([`${r}:1`, B_(p), 'green'], [`${r}:2`, to, 'green']); };
  const items = String(spec || '').split(';').map(s => s.trim()).filter(Boolean);
  if (items.length > 12) throw new Error('At most 12 parts in a lesson circuit.');
  for (const item of items) {
    const w = item.split(/\s+/), t = w[0].toLowerCase(), color = COLORS.includes((w[w.length - 1] || '').toLowerCase()) ? w.pop().toLowerCase() : null;
    if (t === 'led') {
      const p = pin(w[1], 'an LED'), L = id('led'), lx = slot(70);
      parts.push({ id: L, type: 'led', x: lx, y: PY, attrs: { color: color || 'red' } });
      resistor(p, `${L}:A`, lx + 20); wires.push([`${L}:C`, GND, 'black']);
    } else if (t === 'bar') {
      const n = Math.max(1, Math.min(10, +w[2] || 10)), ps = run(w[1], n, 'the LED bar'), L = id('bar'), bx = slot(230);
      parts.push({ id: L, type: 'bar', x: bx, y: PY + 20, attrs: { color: color || 'green' } });
      ps.forEach((p, k) => { resistor(p, `${L}:A${k + 1}`, bx + 20 * k); wires.push([`${L}:C${k + 1}`, GND, 'black']); });
    } else if (t === 'seg7') {
      const ps = run(w[1], 8, 'the 7-segment digit'), S = id('seg'), sx = slot(190) + 40;
      parts.push({ id: S, type: 'seg7', x: sx, y: PY + 80, attrs: { common: 'cathode', color: color || 'red' } });
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'].forEach((seg, k) => resistor(ps[k], `${S}:${seg}`, sx - 40 + 20 * k));
      wires.push([`${S}:COM.1`, GND, 'black']);
    } else if (t === 'btn' || t === 'btnup') {
      const p = pin(w[1], 'a button'), K = id('btn'), kx = slot(100);
      parts.push({ id: K, type: 'btn', x: kx, y: PY, attrs: { color: color || 'green' } });
      wires.push([`${K}:1.l`, B_(p), 'blue'], [`${K}:2.l`, t === 'btn' ? GND : V33, t === 'btn' ? 'black' : 'red']);
    } else if (t === 'pot') {
      const p = pin(w[1], 'a potentiometer'), P = id('pot'), px = slot(90);
      parts.push({ id: P, type: 'pot', x: px, y: PY, attrs: {} });
      wires.push([`${P}:SIG`, B_(p), 'orange'], [`${P}:VCC`, V33, 'red'], [`${P}:GND`, GND, 'black']);
    } else if (t === 'kp') {
      const rows = run(w[1], 4, 'the keypad rows'), cols = run(w[2], 4, 'the keypad columns'), K = id('kp'), kx = slot(190);
      parts.push({ id: K, type: 'kp', x: kx, y: PY + 200, attrs: {} });
      rows.forEach((p, k) => wires.push([`${K}:R${k + 1}`, B_(p), 'blue'])); cols.forEach((p, k) => wires.push([`${K}:C${k + 1}`, B_(p), 'orange']));
    } else if (t === 'dso') {
      const chs = w.slice(1, 3); if (!chs.length) throw new Error('dso needs the pin of channel 1.');
      const O = id('osc'), ox = slot(260);
      parts.push({ id: O, type: 'dso', x: ox, y: PY - 85, attrs: { tdiv: '0.001', tlev: '1.65', tsrc: '1', e2: chs.length > 1 ? '1' : '0', e3: '0', e4: '0' } });
      chs.forEach((c, k) => { const p = probe(c); wires.push([`${O}:CH${k + 1}`, B_(p), k ? 'cyan' : 'yellow']); });   // a probe only looks: it may share a pin
      wires.push([`${O}:GND`, GND, 'black']);
    } else if (t === 'mpu') {
      const { sda, scl } = i2cPair(w[1], w[2], 'MPU-6050'), hi = /^0x69$/i.test(w[3] || '');
      if (w[3] && !/^0x6[89]$/i.test(w[3])) throw new Error('The MPU-6050 answers at 0x68 or 0x69.');
      const U = id('mpu'), ux = slot(200);
      parts.push({ id: U, type: 'mpu6050', x: ux, y: PY, attrs: {} });
      wires.push([`${U}:VCC`, V33, 'red'], [`${U}:GND`, GND, 'black'], [`${U}:SCL`, B_(scl), 'yellow'], [`${U}:SDA`, B_(sda), 'blue'], [`${U}:AD0`, hi ? V33 : GND, hi ? 'red' : 'black']);
    } else if (t === 'rtc') {
      const { sda, scl } = i2cPair(w[1], w[2], 'DS3231 module'), U = id('rtc'), ux = slot(240);
      parts.push({ id: U, type: 'ds3231', x: ux, y: PY, attrs: {} });
      wires.push([`${U}:VCC`, V33, 'red'], [`${U}:GND`, GND, 'black'], [`${U}:SCL`, B_(scl), 'yellow'], [`${U}:SDA`, B_(sda), 'blue']);
    } else if (t === 'lux') {
      const { sda, scl } = i2cPair(w[1], w[2], 'BH1750 module'), U = id('lux'), ux = slot(140);
      parts.push({ id: U, type: 'bh1750', x: ux, y: PY, attrs: {} });
      wires.push([`${U}:VCC`, V33, 'red'], [`${U}:GND`, GND, 'black'], [`${U}:SCL`, B_(scl), 'yellow'], [`${U}:SDA`, B_(sda), 'blue']);
    } else if (t === 'hc595') {
      const sck = pin(w[1], 'the SPI bus SCK'), mosi = pin(w[2], 'the SPI bus MOSI'), rclk = pin(w[3], 'the 74HC595 latch (RCLK)'), miso = w[4] ? pin(w[4], 'the SPI bus MISO') : null;
      const H = id('sr'), L = id('bar'), hx = slot(240);
      parts.push({ id: H, type: 'hc595', x: hx, y: PY - 110, attrs: {} }, { id: L, type: 'bar', x: hx, y: PY + 200, attrs: { color: color || 'red' } });
      wires.push([`${H}:VCC`, V33, 'red'], [`${H}:GND`, GND, 'black'], [`${H}:SER`, B_(mosi), 'blue'], [`${H}:SRCLK`, B_(sck), 'yellow'],
        [`${H}:RCLK`, B_(rclk), 'orange'], [`${H}:OE`, GND, 'black'], [`${H}:SRCLR`, V33, 'red']);
      if (miso) wires.push([`${H}:QH`, B_(miso), 'green']);
      for (let k = 0; k < 8; k++) { const r = id('res'); parts.push({ id: r, type: 'res', x: hx + 20 * k, y: PY + 60, rot: 1, attrs: { value: '330' } }); wires.push([`${r}:1`, `${H}:Q${k}`, 'green'], [`${r}:2`, `${L}:A${k + 1}`, 'green'], [`${L}:C${k + 1}`, GND, 'black']); }
    } else if (t === 'mcp3008') {
      const sck = pin(w[1], 'the SPI bus SCK'), mosi = pin(w[2], 'the SPI bus MOSI'), miso = pin(w[3], 'the SPI bus MISO'), cs = pin(w[4], 'the MCP3008 CS');
      const U = id('adc'), P = id('pot'), ux = slot(260);
      parts.push({ id: U, type: 'mcp3008', x: ux, y: PY - 150, attrs: {} }, { id: P, type: 'pot', x: ux, y: PY + 20, attrs: {} });
      wires.push([`${U}:VCC`, V33, 'red'], [`${U}:VREF`, V33, 'red'], [`${U}:AGND`, GND, 'black'], [`${U}:GND`, GND, 'black'],
        [`${U}:CLK`, B_(sck), 'yellow'], [`${U}:DIN`, B_(mosi), 'blue'], [`${U}:DOUT`, B_(miso), 'green'], [`${U}:CS`, B_(cs), 'orange'],
        [`${P}:SIG`, `${U}:CH0`, 'orange'], [`${P}:VCC`, V33, 'red'], [`${P}:GND`, GND, 'black']);
    } else if (t === 'motor') {
      const en = pin(w[1], 'the motor driver ENA'), in1 = pin(w[2], 'the motor driver IN1'), in2 = pin(w[3], 'the motor driver IN2');
      const Dv = id('drv'), S = id('sup'), Mo = id('mot'), dx = slot(260);
      parts.push({ id: Dv, type: 'l298n', x: dx + 40, y: PY - 40, attrs: { enA: 'pin', enB: 'jumper', reg: 'on' } },
        { id: S, type: 'dcsup', x: dx + 300, y: PY + 290, attrs: { volts: '7.4' } },
        { id: Mo, type: 'dcmotor', x: dx + 40, y: PY + 270, attrs: { rated: '6', rpm: '200', vstart: '1' } });
      wires.push([`${S}:+`, `${Dv}:12V`, 'red'], [`${S}:-`, `${Dv}:GND`, 'black'], [`${Dv}:GND`, GND, 'black'],
        [`${Dv}:ENA`, B_(en), 'orange'], [`${Dv}:IN1`, B_(in1), 'yellow'], [`${Dv}:IN2`, B_(in2), 'blue'],
        [`${Dv}:OUT1`, `${Mo}:M1`, 'red'], [`${Dv}:OUT2`, `${Mo}:M2`, 'black']);
    } else if (t === 'ntc') {
      const p = pin(w[1], 'the NTC module'), N = id('ntc'), nx = slot(90);
      parts.push({ id: N, type: 'ntc', x: nx, y: PY, attrs: { temperature: '24' } });
      wires.push([`${N}:VCC`, V33, 'red'], [`${N}:GND`, GND, 'black'], [`${N}:OUT`, B_(p), 'blue']);
    } else if (t === 'relay') {
      const p = pin(w[1], 'the relay module IN'), R = id('rly'), S = id('psu'), L = id('led'), r = id('res'), rx = slot(330);
      parts.push({ id: R, type: 'relay', x: rx + 120, y: PY, attrs: { trigger: 'high', coil: '5V' } }, { id: S, type: 'psu5', x: rx + 120, y: PY + 170, attrs: {} },
        { id: L, type: 'led', x: rx, y: PY - 40, attrs: { color: 'yellow' } }, { id: r, type: 'res', x: rx - 20, y: PY + 90, attrs: { value: '220' } });
      wires.push([`${S}:5V`, `${R}:VCC`, 'red'], [`${S}:GND`, GND, 'black'], [`${R}:GND`, GND, 'black'], [`${R}:IN`, B_(p), 'orange'],
        [`${R}:COM`, `${S}:5V`, 'red'], [`${R}:NO`, `${L}:A`, 'green'], [`${L}:C`, `${r}:1`, 'green'], [`${r}:2`, GND, 'black']);
    } else if (t === 'stepper') {
      const ps = run(w[1], 4, 'the stepper driver IN1 to IN4'), M_ = id('stp'), S = id('psu'), mx = slot(220);
      parts.push({ id: M_, type: 'stepper', x: mx, y: PY, attrs: {} }, { id: S, type: 'psu5', x: mx, y: PY + 200, attrs: {} });
      ps.forEach((p, k) => wires.push([`${M_}:IN${k + 1}`, B_(p), ['orange', 'yellow', 'green', 'blue'][k]]));
      wires.push([`${M_}:VCC`, `${S}:5V`, 'red'], [`${M_}:GND`, `${S}:GND`, 'black'], [`${S}:GND`, GND, 'black']);
    } else throw new Error(`Unknown part "${w[0]}". Use led, bar, seg7, btn, btnup, pot, kp, dso, mpu, rtc, lux, hc595, mcp3008, motor, ntc, relay or stepper.`);
  }
  return { parts, wires };
}
// the I2C block whose SDA and SCL these pins are (LPC1768: I2C0-2; Blue Pill: I2C1 = 0, I2C2 = 1), or -1
function i2cBus(sda, scl) {
  const pair = sda + ' ' + scl;
  return pair === 'P0.27 P0.28' ? 0 : pair === 'P0.0 P0.1' || pair === 'P0.19 P0.20' ? 1 : pair === 'P0.10 P0.11' ? 2
    : pair === 'PB7 PB6' || pair === 'PB9 PB8' ? 0 : pair === 'PB11 PB10' ? 1 : -1;
}
// a pin as the tests key it: "P1.18" -> "1.18", "PA5" -> "0.5" (port A, B, C = 0, 1, 2)
function pinKey(s) {
  const u = String(s || '').toUpperCase(), a = u.match(/^P([0-4])\.(\d{1,2})$/), b = u.match(/^P([A-C])(\d{1,2})$/);
  if (a) return a[1] + '.' + (+a[2]); if (b) return 'ABC'.indexOf(b[1]) + '.' + (+b[2]); return null;
}
// the I2C devices of a circuit, for the test: [{ type, bus, addr }]
function i2cDevices(spec) {
  const out = [];
  for (const item of String(spec || '').split(';').map(s => s.trim()).filter(Boolean)) {
    const w = item.split(/\s+/), t = w[0].toLowerCase();
    const bus = () => i2cBus(w[1].toUpperCase(), w[2].toUpperCase());
    if (t === 'mpu') out.push({ type: 'mpu6050', bus: bus(), addr: /^0x69$/i.test(w[3] || '') ? 0x69 : 0x68 });
    if (t === 'rtc') out.push({ type: 'ds3231', bus: bus(), addr: 0x68 }, { type: 'at24c32', bus: bus(), addr: 0x57 });   // the module's clock and its EEPROM
    if (t === 'lux') out.push({ type: 'bh1750', bus: bus(), addr: 0x23 });
  }
  return out;
}
// the SPI parts of a circuit, for the test: [{ type, sck, mosi, miso, cs, latch }] (pins as "0.15")
function spiDevices(spec) {
  const out = [], k = p => p ? pinKey(p) : null;
  for (const item of String(spec || '').split(';').map(s => s.trim()).filter(Boolean)) {
    const w = item.split(/\s+/), t = w[0].toLowerCase();
    if (t === 'hc595') out.push({ type: 'hc595', sck: k(w[1]), mosi: k(w[2]), latch: k(w[3]), miso: k(w[4]), cs: null });
    if (t === 'mcp3008') out.push({ type: 'mcp3008', sck: k(w[1]), mosi: k(w[2]), miso: k(w[3]), cs: k(w[4]), latch: null });
  }
  return out;
}
// which pins a test may press: every button, and what it is wired to when pressed (0 = GND, 1 = 3.3 V)
function buttons(spec) {
  const out = {};
  for (const item of String(spec || '').split(';').map(s => s.trim()).filter(Boolean)) {
    const w = item.split(/\s+/), t = w[0].toLowerCase();
    if (t === 'btn' || t === 'btnup') out[w[1].toUpperCase()] = t === 'btn' ? 0 : 1;
  }
  return out;
}
// the analog sensor modules of a circuit, for the test: [{ type, pin }] (pins as "P1.30")
function analogParts(spec) {
  const out = [];
  for (const item of String(spec || '').split(';').map(s => s.trim()).filter(Boolean)) {
    const w = item.split(/\s+/), t = w[0].toLowerCase();
    if (t === 'ntc') out.push({ type: 'ntc', pin: w[1].toUpperCase() });
  }
  return out;
}
module.exports = { parse, buttons, i2cDevices, spiDevices, analogParts, pinKey, boardOf, LPC_PINS, BP_PINS };
