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
   A colour may follow led, bar, seg7 and btn. */
const LPC_PINS = new Set([
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30].map(n => 'P0.' + n),
  ...[0, 1, 4, 8, 9, 10, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31].map(n => 'P1.' + n),
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(n => 'P2.' + n), 'P3.25', 'P3.26', 'P4.28', 'P4.29']);
const BOARDS = { lpc1768: { pins: LPC_PINS, gnd: 'GND.3', v33: '3V3.3' } };
const RY = 380, PY = 480;   // resistors stand in a row under the board, the parts sit under them
const COLORS = ['red', 'green', 'yellow', 'blue', 'orange', 'white', 'purple'];

function parse(spec, board = 'lpc1768') {
  const B = BOARDS[board]; if (!B) throw new Error('No circuits for the board "' + board + '" yet.');
  const parts = [], wires = [], used = new Map(), count = {};
  const id = t => t + (count[t] = (count[t] || 0) + 1);
  const pin = (s, why) => {
    const m = String(s || '').toUpperCase().match(/^P([0-4])\.(\d{1,2})$/), p = m && 'P' + m[1] + '.' + (+m[2]);
    if (!p || !B.pins.has(p)) throw new Error(`"${s}" is not a pin of the ${board.toUpperCase()} board.`);
    if (used.has(p)) throw new Error(`${p} is used twice (${used.get(p)} and ${why}).`);
    used.set(p, why); return p;
  };
  const probe = s => { const m = String(s || '').toUpperCase().match(/^P([0-4])\.(\d{1,2})$/), p = m && 'P' + m[1] + '.' + (+m[2]); if (!p || !B.pins.has(p)) throw new Error(`"${s}" is not a pin of the ${board.toUpperCase()} board.`); return p; };
  const next = (p, k) => { const [port, n] = p.slice(1).split('.'); return 'P' + port + '.' + (+n + k); };
  const run = (first, n, why) => { const p0 = pin(first, why); const out = [p0]; for (let k = 1; k < n; k++) out.push(pin(next(p0, k), why)); return out; };
  const B_ = p => `${board}:${p}`, GND = B_(B.gnd), V33 = B_(B.v33);
  let x = 80;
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
      parts.push({ id: L, type: 'bar', x: bx, y: PY, attrs: { color: color || 'green' } });
      ps.forEach((p, k) => { resistor(p, `${L}:A${k + 1}`, bx + 20 * k); wires.push([`${L}:C${k + 1}`, GND, 'black']); });
    } else if (t === 'seg7') {
      const ps = run(w[1], 8, 'the 7-segment digit'), S = id('seg'), sx = slot(190) + 40;
      parts.push({ id: S, type: 'seg7', x: sx, y: PY + 20, attrs: { common: 'cathode', color: color || 'red' } });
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
    } else throw new Error(`Unknown part "${w[0]}". Use led, bar, seg7, btn, btnup, pot, kp or dso.`);
  }
  return { parts, wires };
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
module.exports = { parse, buttons, LPC_PINS };
