// ===== Part artwork redo (30 Dec 2026, after the user's review of 136 parts against photos of the real parts).
// Only the parts the user found flat, unattractive or unlike the real part are redrawn here; each keeps its size in the circuit and its pins,
// except the SD card module (its real header order GND VCC MISO MOSI SCK CS) and the W25Q flash module (the real 6-pin board: VCC CS DO GND CLK DI
// down one edge; WP and HOLD are tied high on the board). Left as they were, on purpose: the potentiometer, the IR remote, the 5 V supply, the parts
// drawn from the user's own photos, and the visuals added to show motion (ZMPT101B screen, YF-S201 window, encoder cap).
// This file loads after every part file: it swaps in the new drawings (a part's svg, or DEVDRAW for the basic parts) and the new boxes and pins.
(() => {
const NEWART = {}, NEWPINS = {}, OLD = {};
let PW0 = null; const devPw = t => PW0 || devPower(t);   // the supply state the caller passed to the part's svg(p, pw), else the circuit's
for (const k of ['stepper', 'irlz44n', 'bme280', 'bh1750', 'phsensor']) OLD[k] = I2CD[k].svg;
// DHT11 / DHT22 with depth: front face, top and right faces in a slight oblique view, holes with inner walls, soft shadow. Pins unchanged.
(() => {
const leg = (x, y1) => `<rect x="${x - 2.2}" y="${y1}" width="4.4" height="${-y1}" fill="url(#lg)"/>`;
const st0 = p => run && M ? devOf(p) : {};
const pill = (p, y) => { const st = st0(p); return run && M && st.t != null ? svState(p, 30, y, st.t.toFixed(1) + ' C · ' + (st.h || 0).toFixed(0) + ' %') : ''; };
// a box seen from the front with its top and right faces: x, y, w, h of the front face, depth offset (dx, -dy)
const box3 = (u, x, y, w, h, d, cTop, cSide, fFront) => `<path d="M${x} ${y}l${d} ${-d}h${w}l${-d} ${d}z" fill="${cTop}"/><path d="M${x + w} ${y}l${d} ${-d}v${h}l${-d} ${d}z" fill="${cSide}"/>`
  + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fFront}"/>`;
const holes = (cells, deep, wallL, wallB, rim) => cells.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.2" fill="${deep}"/>`
  + `<path d="M${x} ${y + h}V${y + 1.5}l${Math.min(3, w * .25)} ${Math.min(3, h * .25)}V${y + h}z" fill="${wallL}"/><path d="M${x} ${y + h}h${w}l-${Math.min(3, w * .25)} -${Math.min(2.4, h * .22)}H${x + Math.min(3, w * .25)}z" fill="${wallB}"/>`
  + `<path d="M${x + w + .5} ${y}V${y + h + .5}H${x}" fill="none" stroke="${rim}" stroke-width=".9"/>`).join('');
const defs = u => `<defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7d848b"/><stop offset=".4" stop-color="#eef1f3"/><stop offset="1" stop-color="#8a9198"/></linearGradient>`
  + `<radialGradient id="sh${u}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`
  + `<linearGradient id="b1${u}" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#8fd2f4"/><stop offset=".5" stop-color="#5fb8e8"/><stop offset="1" stop-color="#3f9bd2"/></linearGradient>`
  + `<linearGradient id="w1${u}" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f0f0ed"/><stop offset="1" stop-color="#d8d8d3"/></linearGradient></defs>`;

NEWART.dht11 = p => {
  const u = p.id, W = 86, H = 108, d = 10, x0 = 30 - W / 2 - 4, yb = -12, y0 = yb - H;
  let s = defs(u) + `<ellipse cx="${30 + 6}" cy="${yb + 4}" rx="${W * .62}" ry="10" fill="url(#sh${u})"/>` + [0, 20, 40, 60].map(x => leg(x, yb)).join('');
  s += box3(u, x0, y0, W, H, d, '#a9def7', '#2f86bb', `url(#b1${u})`);
  s += `<path d="M${x0} ${y0}h${W}v${H}h${-W}z" fill="none" stroke="#2b7fb3" stroke-width="1"/><path d="M${x0 + 1.5} ${y0 + H - 2}V${y0 + 1.5}H${x0 + W - 2}" fill="none" stroke="#c4ebfb" stroke-width="1.4"/>`;
  // the raised grille frame and the plain bottom band with its step
  s += `<rect x="${x0 + 5}" y="${y0 + 5}" width="${W - 10}" height="${H * .74}" rx="2" fill="none" stroke="#2e88bf" stroke-opacity=".55" stroke-width="1.2"/>`
    + `<path d="M${x0 + 1} ${y0 + H * .83}h${W - 2}" stroke="#2f86bb" stroke-width="1.4"/><path d="M${x0 + 1} ${y0 + H * .83 + 1.6}h${W - 2}" stroke="#b9e6fa" stroke-width="1"/>`;
  const cw = 13.5, ch = 11.5, px = 17.5, py = 15.4, gx = x0 + (W - (3 * px + cw)) / 2, gy = y0 + 11, cells = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) cells.push([+(gx + c * px).toFixed(1), +(gy + r * py).toFixed(1), cw, ch]);
  s += holes(cells, '#163f5c', '#2e79a9', '#3f93c6', '#b5e3f8');
  s += `<path d="M${x0 + 4} ${y0 + 4}l14 0l-14 30z" fill="#fff" opacity=".12"/>`;
  return s + pill(p, y0 - d - 14);
};

NEWART.dht22 = p => {
  const u = p.id, W = 92, Hb = 124, Ht = 26, d = 12, x0 = 30 - W / 2 - 5, yb = -12, y0 = yb - Hb, tw = 52, sh = 12, tx = 30 - tw / 2 - 5;
  const front = `M${x0} ${yb}V${y0 + sh}L${x0 + sh} ${y0}H${tx}V${y0 - Ht + 4}q0 -4 4 -4H${tx + tw - 4}q4 0 4 4V${y0}H${x0 + W - sh}L${x0 + W} ${y0 + sh}V${yb}z`;
  let s = defs(u) + `<ellipse cx="${30 + 6}" cy="${yb + 4}" rx="${W * .62}" ry="10" fill="url(#sh${u})"/>` + [0, 20, 40, 60].map(x => leg(x, yb)).join('');
  // top and right faces (the tab, the shoulders and the right side) shifted by the depth
  s += `<path d="${front}" transform="translate(${d} ${-d})" fill="#d6d7d1" stroke="#b3b4ae" stroke-width=".8"/>`
    + `<path d="M${x0 + W} ${y0 + sh}l${d} ${-d}V${yb - d}l${-d} ${d}z" fill="#b8b9b3"/><path d="M${tx} ${y0 - Ht + 4}l${d} ${-d}h${tw}l${-d} ${d}z" fill="#ececea"/>`;
  s += `<path d="${front}" fill="url(#w1${u})" stroke="#a9aaa4" stroke-width="1"/><path d="M${x0 + 1.5} ${yb - 2}V${y0 + sh}L${x0 + sh} ${y0 + 1.5}" fill="none" stroke="#fff" stroke-width="1.6"/>`;
  s += `<circle cx="${30 - 5}" cy="${y0 - Ht / 2}" r="8.5" fill="#f4f5f6" stroke="#9c9d97" stroke-width="1.2"/><path d="M${30 - 12} ${y0 - Ht / 2}a7 7 0 0 1 14 0" fill="none" stroke="#7f817c" stroke-width="2"/>`;
  const sq = 10.5, pc = 15.5, rp = 14, gy = y0 + 8, cx0 = 30 - 5, cells = [];
  for (let r = 0; r < 6; r++) {
    const y = +(gy + r * rp).toFixed(1);
    for (const k of [-1, 0, 1]) cells.push([+(cx0 + k * pc - sq / 2).toFixed(1), y, sq, sq - 1]);
    if (r > 0) cells.push([x0 + 5, y, 13, sq - 1], [x0 + W - 18, y, 13, sq - 1]);
  }
  s += holes(cells, '#3d403f', '#7b7e7b', '#a3a6a2', '#ffffff');
  s += `<text x="${cx0}" y="${yb - 17}" fill="#c3c4bf" font-size="8" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" letter-spacing=".5">AM2302</text><text x="${cx0 + .6}" y="${yb - 16.4}" fill="#ffffff" opacity=".7" font-size="8" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" letter-spacing=".5">AM2302</text>`
    + `<text x="${cx0}" y="${yb - 6}" fill="#c3c4bf" font-size="6" text-anchor="middle" font-family="Arial, sans-serif">SN170736E3C</text>`;
  return s + pill(p, y0 - Ht - d - 14);
};
})();

// The 14 flat parts, redrawn at their CURRENT size (pins unchanged), with depth: board edges, chip bodies, metal parts, shadows.
(() => {
const G = (id, c1, c2, vert) => `<linearGradient id="${id}" x1="0" y1="0" x2="${vert ? 0 : 1}" y2="${vert ? 1 : 0}"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`;
const leg = (x1, y1, x2, y2, w) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#8e959d" stroke-width="${w || 2.2}" stroke-linecap="round"/><path d="M${x1 - 0.4} ${y1}L${x2 - 0.4} ${y2}" stroke="#e3e7eb" stroke-width="${(w || 2.2) * 0.35}" stroke-linecap="round"/>`;
const lbl = (x, y, t, c, sz, anc) => `<text x="${x}" y="${y}" fill="${c || '#eef4ff'}" font-size="${sz || 5.4}" text-anchor="${anc || 'middle'}" font-family="Consolas, 'DejaVu Sans Mono', monospace" font-weight="700">${t}</text>`;
const shadow = (x, y, w, h, r) => `<rect x="${x + 3}" y="${y + 5}" width="${w}" height="${h}" rx="${r || 4}" fill="#000" opacity=".16"/>`;

// ---- pushbutton: 6 x 6 mm tactile switch, black body, silver plate, round cap (same as the earlier preview)
NEWART.btn = t => {
  const a = t.attrs || {}, id = t.id, c = ({ green: '#2ecc71', red: '#e84a5f', blue: '#3b9dff', yellow: '#f4d03f', white: '#eee', black: '#333' })[a.color] || '#2ecc71', dn = t.down;
  return `<defs>${G('bp' + id, '#f2f4f6', '#9aa1a9')}<radialGradient id="bc${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>`
    + leg(0, 0, 8, 0, 3) + leg(52, 0, 60, 0, 3) + leg(0, 40, 8, 40, 3) + leg(52, 40, 60, 40, 3) + shadow(6.5, -3.5, 47, 47, 2)
    + `<rect x="6.5" y="-3.5" width="47" height="47" rx="2" fill="#1b1c1f" stroke="#000"/><rect x="9" y="-1" width="42" height="42" rx="1.2" fill="url(#bp${id})" stroke="#6f767e" stroke-width=".8"/>`
    + `<path d="M15 -1v-2.5h8v2.5M37 -1v-2.5h8v2.5M15 41v2.5h8v-2.5M37 41v2.5h8v-2.5" fill="#c4c9ce" stroke="#6f767e" stroke-width=".6"/>`
    + [[11.5, 1.5], [48.5, 1.5], [11.5, 38.5], [48.5, 38.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.3" fill="#26282c"/>`).join('')
    + `<circle cx="30" cy="20" r="17.5" fill="#8d949b"/><circle cx="30" cy="20" r="16" fill="#2b2d31"/>`
    + `<circle cx="30.8" cy="21.6" r="${dn ? 13.5 : 14.5}" fill="#000" opacity=".35"/>`
    + `<circle class="cap" data-b="${id}" cx="30" cy="${dn ? 20.6 : 20}" r="${dn ? 13.5 : 14.5}" fill="${dn ? '#1f9e52' : c}" stroke="#0007" stroke-width="1.2" style="cursor:pointer"/>`
    + (dn ? '' : `<circle cx="30" cy="20" r="14.5" fill="url(#bc${id})" pointer-events="none"/>`);
};

// ---- slide switch (SS12D00) from the side, current size: silver case, black base and lever, 3 legs
NEWART.sw = t => {
  const id = t.id, lx = t.pos ? 28 : 12;
  return `<defs>${G('sc' + id, '#f6f8fa', '#8b939b', true)}${G('sl' + id, '#45474c', '#0d0e10')}</defs>`
    + leg(0, -8, 0, 0, 2.6) + leg(20, -8, 20, 0, 2.6) + leg(40, -8, 40, 0, 2.6) + shadow(-14, -30, 68, 24, 2)
    + `<rect x="-14" y="-12" width="68" height="5" rx="1" fill="#1d1e21"/>`
    + `<path d="M-14 -12V-30h68v18z" fill="url(#sc${id})" stroke="#6c737b" stroke-width=".9"/><path d="M-14 -30l3 -3h68l-3 3z" fill="#e9edf0" stroke="#6c737b" stroke-width=".6"/>`
    + `<path d="M-14 -15h68" stroke="#6c737b" stroke-width=".6"/><rect x="-19" y="-20" width="5" height="7" rx="1" fill="#c0c6cc" stroke="#6c737b" stroke-width=".6"/><rect x="54" y="-20" width="5" height="7" rx="1" fill="#c0c6cc" stroke="#6c737b" stroke-width=".6"/>`
    + `<rect x="3" y="-34" width="34" height="3" rx="1" fill="#2a2c30"/>`
    + `<rect class="sw" data-sw="${id}" x="${lx - 7}" y="-44" width="14" height="13" rx="2" fill="url(#sl${id})" stroke="#000" style="cursor:pointer"/><path d="M${lx - 4} -42v9" stroke="#ffffff30" stroke-width="2" pointer-events="none"/>`;
};

// ---- W25Q32 module: blue board, 8 pins on the top edge, SOIC-8 chip
NEWART.w25q = t => {
  const u = t.id, pw = devPw(t);
  return a6defs(u) + a6board(u, -10, -10, 160, 68, 'blue', 4) + a6hole(u, -1, 49, 4) + a6hole(u, 141, 49, 4)
    + ['VCC', 'GND', 'CLK', 'DI', 'DO', 'CS', 'WP', 'HOLD'].map((n, i) => a6hdr(u, i * 20, 0) + lbl(i * 20, 18, n, '#eef4ff', 5)).join('')
    + a6ic(u, 48, 27, 40, 22, 4, '25Q32JV', '') + a6smdcap(u, 104, 36, 9) + a6res(u, 18, 30, 14, 7, '103') + a6res(u, 18, 41, 14, 7, '103') + a6led(u, 112, 47, 8, 5, '#ff3b30', pw.on);
};

// ---- micro SD card module: blue board, 6 pins, buffer chip, regulator, metal micro SD socket with a card in it
NEWART.sdcard = t => {
  const u = t.id, st = devOf(t);
  let s = a6defs(u) + a6board(u, -10, -10, 140, 94, 'blue', 4) + a6hole(u, -1, 75, 4) + a6hole(u, 121, -1, 4)
    + ['VCC', 'GND', 'SCK', 'MOSI', 'MISO', 'CS'].map((n, i) => a6hdr(u, i * 20, 0) + lbl(i * 20, 17, n, '#eef4ff', 4.8)).join('')
    + a6ic(u, 0, 30, 36, 16, 7, 'LVC125A', '') + a6dpak(u, 8, 62, 28, 14, '1117', 3) + a6smdcap(u, 46, 34, 8) + a6res(u, 42, 58, 12, 6, '');
  s += `<rect x="58" y="26" width="64" height="54" rx="2" fill="url(#a6tin${u})" stroke="#7a8188"/><path d="M62 32h56M62 74h56" stroke="#8b9198" stroke-width="1"/><rect x="64" y="38" width="52" height="30" rx="1" fill="#000" opacity=".08"/>`
    + `<path d="M66 80v6h48v-6" fill="#1c1d21" stroke="#000"/><path d="M70 82h40" stroke="#3a3c41"/>` + lbl(90, 54, 'microSD', '#5d646b', 6);
  return s;
};

// ---- DIP-16 chip at the current pin rows: black body in the middle, long tinned legs out to the pads
const dip = (u, top, bot, yb, lab, sub) => {
  const by = (yb - 40) / 2; let s = a6defs(u);
  for (let i = 0; i < 8; i++) s += `<path d="M${i * 20 - 2} 0V${by - 6}h-1.6v6h7.2v-6h-1.6V0z" fill="url(#a6tin${u})" stroke="#8b9198" stroke-width=".4"/><path d="M${i * 20 - 2} ${yb}V${by + 46}h-1.6v-6h7.2v6h-1.6V${yb}z" fill="url(#a6tin${u})" stroke="#8b9198" stroke-width=".4"/>`;
  s += shadow(-8, by, 156, 40, 3) + `<rect x="-8" y="${by}" width="156" height="40" rx="3" fill="url(#a6ic${u})" stroke="#000"/><rect x="-6" y="${by + 2}" width="152" height="3" rx="1.5" fill="#fff" opacity=".07"/>`
    + `<path d="M-8 ${by + 14}a6 6 0 0 1 0 12z" fill="#0b0c0e"/><circle cx="3" cy="${by + 32}" r="2.6" fill="#0b0c0e"/>`
    + `<text x="70" y="${by + 19}" fill="#c9ccd2" font-size="9.5" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">${lab}</text><text x="70" y="${by + 31}" fill="#8a8f97" font-size="6" text-anchor="middle" font-family="Arial, sans-serif">${sub}</text>`;
  s += top.map((n, i) => `<text x="${i * 20}" y="-8" fill="#7d858e" font-size="5.5" text-anchor="middle" font-family="monospace">${n}</text>`).join('') + bot.map((n, i) => `<text x="${i * 20}" y="${yb + 14}" fill="#7d858e" font-size="5.5" text-anchor="middle" font-family="monospace">${n}</text>`).join('');
  return s;
};
NEWART.hc595 = t => { const st = devOf(t), pw = devPw(t); return dip595(t) + (run && M && pw.on ? svState(t, 70, 118, 'Q7..Q0 ' + [7, 6, 5, 4, 3, 2, 1, 0].map(i => (st.q >> i) & 1).join('')) : '') };
const dip595 = t => dip(t.id, ['VCC', 'GND', 'SER', 'SRCLK', 'RCLK', 'OE', 'SRCLR', "QH'"], ['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7'], 92, '74HC595N', 'E4  2611');
NEWART.mcp3008 = t => dip(t.id, ['CH0', 'CH1', 'CH2', 'CH3', 'CH4', 'CH5', 'CH6', 'CH7'], ['VDD', 'VREF', 'AGND', 'CLK', 'DOUT', 'DIN', 'CS', 'DGND'], 68, 'MCP3008-I/P', '2546KQ');

// ---- USB logic analyzer (24 MHz, 8 channels): black aluminium case, 9-pin header on the left, micro USB at the bottom
NEWART.la = t => {
  const u = t.id;
  let s = a6defs(u) + shadow(12, -12, 74, 190, 8)
    + `<defs>${G('lc' + u, '#3a3d43', '#111214')}${G('le' + u, '#55595f', '#1b1c1f', true)}</defs>`
    + `<rect x="12" y="-12" width="74" height="190" rx="8" fill="url(#lc${u})" stroke="#000"/><rect x="14" y="-10" width="70" height="5" rx="3" fill="#fff" opacity=".08"/>`
    + `<rect x="80" y="-6" width="5" height="178" rx="2" fill="url(#le${u})" opacity=".6"/>`
    + `<rect x="-10" y="-11" width="24" height="182" rx="2" fill="#17181b" stroke="#000"/>`
    + Object.keys(D.la.pins).map((k, i) => a6hdr(u, 0, i * 20) + lbl(20, i * 20 + 2.5, k, '#e8eef6', 5.4, 'start')).join('')
    + `<g transform="rotate(90 60 84)">${lbl(60, 80, 'USB LOGIC ANALYZER', '#e8eef6', 7.2)}${lbl(60, 91, '24MHz  8CH', '#9aa3b0', 6)}</g>`
    + `<rect x="36" y="170" width="26" height="10" rx="2" fill="url(#a6tin${u})" stroke="#7a8188"/><rect x="40" y="173" width="18" height="4" rx="1" fill="#2a2c30"/>`
    + `<circle cx="72" cy="6" r="3" fill="#35e06b" opacity=".85"/>`;
  return s;
};


// ---- bench DSO: grey case, colour screen, knobs and keys; the 4 inputs (BNC rings) along the top edge
NEWART.dso = t => {
  const u = t.id; let s = `<defs>${G('dc' + u, '#4a515c', '#262b33', true)}</defs>` + shadow(-14, -12, 136, 106, 6)
    + `<rect x="-14" y="-12" width="136" height="106" rx="6" fill="url(#dc${u})" stroke="#15181d"/><rect x="-12" y="-10" width="132" height="4" rx="2" fill="#fff" opacity=".08"/>`
    + ['CH1', 'CH2', 'CH3', 'CH4', 'GND'].map((n, i) => `<circle cx="${i * 20}" cy="0" r="8.5" fill="#c3c9cf" stroke="#5b636c"/><circle cx="${i * 20}" cy="0" r="6.4" fill="${i < 4 ? SC_COL[i] : '#9aa3ad'}" opacity=".9"/>` + lbl(i * 20, 16, n, i < 4 ? SC_COL[i] : '#cfd6df', 5.2)).join('')
    + `<rect x="-8" y="22" width="84" height="64" rx="3" fill="#0a0d12" stroke="#5b636c" stroke-width="1.5"/>`;
  for (let i = 1; i < 10; i++) s += `<path d="M${-6 + i * 8} 24v60" stroke="#1d2530"/>`; for (let i = 1; i < 8; i++) s += `<path d="M-6 ${24 + i * 7.5}h80" stroke="#1d2530"/>`;
  s += `<path d="M-4 70h10v-24h16v24h16v-24h16v24h12" fill="none" stroke="#ffd84a" stroke-width="1.4"/><path d="M-4 54c8 -14 14 -14 20 0s14 14 20 0 14 -14 20 0 12 14 16 0" fill="none" stroke="#4de1ff" stroke-width="1.2"/>`
    + [[90, 32], [108, 32], [90, 52], [108, 52]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6.5" fill="#1b1e23" stroke="#71798a"/><path d="M${x} ${y - 6}v4" stroke="#cfd6df" stroke-width="1.2"/>`).join('')
    + [84, 94, 104, 114].map((x, i) => `<rect x="${x - 4}" y="68" width="8" height="6" rx="1.5" fill="${['#e8eef6', '#ffd84a', '#4de1ff', '#ff6b6b'][i]}" opacity=".85"/>`).join('')
    + `<rect x="80" y="78" width="38" height="8" rx="2" fill="#2ea44f"/>` + lbl(99, 84, 'RUN', '#fff', 5) + lbl(30, 92, 'DSO 4CH', '#9fb0c7', 5);
  return s;
};

// ---- analog CRO: grey-green cabinet, rectangular green CRT with graticule, knobs; 2 inputs + GND on top
NEWART.cro = t => {
  const u = t.id; let s = `<defs>${G('cc' + u, '#7d8370', '#4e5345', true)}<radialGradient id="cg${u}" cx=".5" cy=".5" r=".7"><stop offset="0" stop-color="#0d2615"/><stop offset="1" stop-color="#030a05"/></radialGradient></defs>` + shadow(-14, -12, 116, 106, 6)
    + `<rect x="-14" y="-12" width="116" height="106" rx="6" fill="url(#cc${u})" stroke="#2b2e25"/><rect x="-12" y="-10" width="112" height="4" rx="2" fill="#fff" opacity=".1"/>`
    + ['CH1', 'CH2', 'GND'].map((n, i) => `<circle cx="${i * 20}" cy="0" r="8.5" fill="#c3c9cf" stroke="#4e5345"/><circle cx="${i * 20}" cy="0" r="5" fill="#2a2d26"/>` + lbl(i * 20, 16, n, '#eef2e2', 5.2)).join('')
    + `<rect x="-8" y="22" width="68" height="56" rx="8" fill="#1c1e19" stroke="#2b2e25" stroke-width="2"/><rect x="-4" y="26" width="60" height="48" rx="6" fill="url(#cg${u})"/>`;
  for (let i = 1; i < 10; i++) s += `<path d="M${-4 + i * 6} 26v48" stroke="#1a4a28" stroke-width=".6"/>`; for (let i = 1; i < 8; i++) s += `<path d="M-4 ${26 + i * 6}h60" stroke="#1a4a28" stroke-width=".6"/>`;
  s += `<path d="M-2 50c6 -14 10 -14 14 0s10 14 14 0 10 -14 14 0 10 14 12 0" fill="none" stroke="#7dff99" stroke-width="1.5"/><path d="M-2 50c6 -14 10 -14 14 0s10 14 14 0 10 -14 14 0 10 14 12 0" fill="none" stroke="#7dff99" stroke-width="4" opacity=".2"/>`
    + [[76, 34], [92, 34], [76, 56], [92, 56]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#d9dbd0" stroke="#2b2e25"/><circle cx="${x}" cy="${y}" r="4.5" fill="#1d1f1a"/><path d="M${x} ${y - 4}v3" stroke="#e9eedb" stroke-width="1.2"/>`).join('')
    + `<rect x="68" y="72" width="30" height="9" rx="2" fill="#2b2e25"/>` + lbl(83, 79, 'POWER', '#e9eedb', 4.6) + lbl(26, 88, 'CRO 2CH', '#e9eedb', 5);
  return s;
};

// ---- LDR module: blue board, 4 pins on top, LM393, blue trimmer, 2 LEDs, the LDR at the far end on its legs
NEWART.ldr = t => {
  const u = t.id, pw = devPw(t);
  let s = a6defs(u) + a6board(u, -14, -10, 88, 118, 'blue', 4) + a6hole(u, 30, 62, 5)
    + ['VCC', 'GND', 'DO', 'AO'].map((n, i) => a6hdr(u, i * 20, 0) + lbl(i * 20, 17, n, '#eef4ff', 5)).join('')
    + a6ic(u, -4, 28, 30, 20, 4, '393', '') + a6trim(u, 48, 38, 22) + a6res(u, -6, 80, 14, 7, '103') + a6res(u, 12, 80, 14, 7, '103') + a6res(u, 44, 80, 14, 7, '102')
    + a6led(u, -4, 94, 9, 5, '#ff3b30', pw.on) + a6led(u, 56, 94, 9, 5, '#35e06b', pw.on && lvl(t.id + ':DO') === 0) + lbl(0, 104, 'PWR', '#eef4ff', 4.2) + lbl(60, 104, 'DO', '#eef4ff', 4.2);
  s += `<path d="M24 106V128M36 106V128" stroke="#aab" stroke-width="1.8"/><circle cx="31" cy="${137}" r="15" fill="#000" opacity=".2"/><circle cx="30" cy="134" r="15" fill="#efe7d2" stroke="#b9ad8c"/>`
    + `<path d="M19 127h22v3.5h-22v3.5h22v3.5h-22v3.5h22" fill="none" stroke="#c8662a" stroke-width="1.7"/><circle cx="26" cy="129" r="4" fill="#fff" opacity=".35"/>`;
  return s;
};

// ---- PIR (HC-SR501): green board, faceted Fresnel dome with shading, 3 pins on the top edge
NEWART.pir = t => {
  const u = t.id, cx = 20, cy = 58, R = 44;
  let s = a6defs(u) + a6board(u, -30, -10, 100, 122, 'green', 4) + a6hole(u, -20, 100, 4) + a6hole(u, 60, 100, 4) + a6hole(u, -20, 4, 4) + a6hole(u, 60, 4, 4)
    + ['VCC', 'OUT', 'GND'].map((n, i) => a6hdr(u, i * 20, 0) + lbl(i * 20, 17, n, '#eefaf0', 5)).join('');
  s += `<rect x="${cx - R - 4}" y="${cy - R - 4}" width="${2 * R + 8}" height="${2 * R + 8}" rx="6" fill="#ecece6" stroke="#bdbdb5"/>`
    + `<radialGradient id="pd${u}" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#eeeee8"/><stop offset="1" stop-color="#b9b9b1"/></radialGradient>`
    + `<circle cx="${cx + 2}" cy="${cy + 4}" r="${R}" fill="#000" opacity=".18"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#pd${u})" stroke="#a9a9a1"/>`
    + `<clipPath id="pc${u}"><circle cx="${cx}" cy="${cy}" r="${R - 1}"/></clipPath><g clip-path="url(#pc${u})" fill="none" stroke="#c2c2ba" stroke-width="1.1">`;
  for (let i = -4; i <= 4; i++) { const k = i / 4.5; s += `<ellipse cx="${cx}" cy="${(cy + k * R).toFixed(1)}" rx="${R}" ry="${(R * Math.sqrt(1 - k * k) * .2).toFixed(1)}"/>`; }
  for (let i = -4; i <= 4; i++) s += `<ellipse cx="${(cx + i / 4.5 * R).toFixed(1)}" cy="${cy}" rx="${(R * Math.sqrt(1 - (i / 4.5) ** 2) * .2).toFixed(1)}" ry="${R}"/>`;
  s += `</g><ellipse cx="${cx - R * .32}" cy="${cy - R * .38}" rx="${R * .32}" ry="${R * .2}" fill="#fff" opacity=".55"/>`;
  const st = devOf(t); return s + (run && M ? svState(t, 20, -24, st.out ? 'motion: OUT high' : 'no motion') : '');
};

// ---- red TFT boards at the current size: header with the board's own labels, glass module, the live screen area kept where it was
const tft = (t, ty, pinsLab, title) => {
  const m = TFTM[ty], SW = Math.round(m.w * m.sc), SH = Math.round(m.h * m.sc), BW = Math.max(150, SW + 16), u = t.id, st = devOf(t), pw = devPw(t), BWb = Math.max(BW, 166);
  const ax = (BW - 20 - SW) / 2, lv = spiLv(t, 'LED'), bl = lv !== 0, live = pw.on && st.on && !st.sleep && st.rst !== 0, now = devNow();
  let s = a6defs(u) + a6board(u, -12, -12, BWb + 2, SH + 52, 'red', 5) + a6hole(u, -2, SH + 30, 4) + a6hole(u, BWb - 20, SH + 30, 4)
    + pinsLab.map((n, i) => a6hdr(u, i * 20, 0) + lbl(i * 20, 15, n, '#fff3f0', 4.4)).join('')
    + `<rect x="${ax - 6}" y="18" width="${SW + 12}" height="${SH + 12}" rx="2" fill="#16181c" stroke="#000"/><rect x="${ax - 6}" y="18" width="${SW + 12}" height="3" fill="#fff" opacity=".1"/>`;
  if (live) {
    const k = st.ver + '|' + st.inv + '|' + (st.mad & 8) + '|' + bl, cv = tftCanvasOk();
    if (st.shownK !== k) { if (tftDue(st, now)) { if (cv) tftRgba(st, m, bl); else { st.img = tftPng(st, m, bl) } st.shownK = k; st.tPres = now; st.defer = 0 } else { st.defer = (st.defer || 0) + 1; if (!st.tm) st.tm = setTimeout(() => { st.tm = 0; spiShow() }, 16) } }
    if (cv && !st.rgba) tftRgba(st, m, bl);
    s += cv ? `<foreignObject x="${ax}" y="24" width="${SW}" height="${SH}" style="pointer-events:none"><canvas data-tft="${t.id}" width="${m.w}" height="${m.h}" style="display:block;width:${SW}px;height:${SH}px;pointer-events:none"></canvas></foreignObject>`
      : `<image x="${ax}" y="24" width="${SW}" height="${SH}" href="data:image/png;base64,${st.img}" preserveAspectRatio="none"/>`;
  } else {
    s += `<rect x="${ax}" y="24" width="${SW}" height="${SH}" fill="${pw.on && bl ? '#d8dde6' : 'url(#a6glass' + u + ')'}" opacity="${pw.on && bl ? .55 : 1}"/><path d="M${ax} 24h${SW * .45}l${-SW * .25} ${SH}h${-SW * .2}z" fill="#fff" opacity=".04"/>`
      + `<text x="${ax + SW / 2}" y="${24 + SH / 2}" fill="${pw.on && bl ? '#3a3f47' : '#7d8794'}" font-size="7" text-anchor="middle" font-family="monospace">${pw.on ? (st.rst === 0 ? 'in reset' : st.sleep ? 'sleep' : 'display off') : 'no power'}</text>`;
  }
  return s + lbl((BW - 20) / 2, SH + 44, title, '#fff3f0', 5.4);
};
NEWART.tft7735 = t => tft(t, 'tft7735', ['VCC', 'GND', 'CS', 'RESET', 'A0', 'SDA', 'SCK', 'LED'], '1.8 SPI 128*160');
NEWART.tft9341 = t => tft(t, 'tft9341', ['VCC', 'GND', 'CS', 'RESET', 'DC', 'SDI', 'SCK', 'LED'], '2.8 TFT SPI 240x320');
})();

// Items 1-11 (pins unchanged, current size): LCD 16x2, HC-SR04, MAX7219 8x8, BME280, BH1750, ULN2003 LEDs, IR remote keys, LED, RGB LED, buzzer, IRLZ44N, pH board.
(() => {
const lbl = (x, y, t, c, sz, anc) => `<text x="${x}" y="${y}" fill="${c || '#eef4ff'}" font-size="${sz || 5.4}" text-anchor="${anc || 'middle'}" font-family="Consolas, 'DejaVu Sans Mono', monospace" font-weight="700">${t}</text>`;

// LCD 16x2: the same size as now, the board BELOW its pin row (pin 1 top left, as on the real module), nothing printed on the board
NEWART.lcd = t => {
  const L = devOf(t), u = t.id, aw = wires.some(w => w[0] == t.id + ':A' || w[1] == t.id + ':A' || w[0] == t.id + ':K' || w[1] == t.id + ':K'), bl = aw ? (lvl(t.id + ':A') === 1 && lvl(t.id + ':K') === 0) : true, on = L.pw && L.disp;
  const bg = !L.pw ? '#6e7c2c' : bl ? '#c6dc34' : '#8f9c38', bg2 = !L.pw ? '#5d6a24' : bl ? '#b4cc22' : '#7f8a2e', ink = '#16210a';
  let s = a6defs(u) + a6board(u, -24, -12, 368, 146, 'dkgreen', 6) + [[-14, -2], [334, -2], [-14, 124], [334, 124]].map(([x, y]) => a6hole(u, x, y, 4)).join('')
    + lbl(-12, 3, '1', '#e9f6ec', 7, 'end') + lbl(312, 3, '16', '#e9f6ec', 7, 'start')
    + `<rect x="-8" y="16" width="336" height="92" rx="2" fill="#0d0e10"/><rect x="-8" y="16" width="336" height="2" fill="#fff" opacity=".1"/><rect x="328" y="46" width="6" height="30" rx="1" fill="#ecece4" stroke="#b9b9b0" stroke-width=".8"/>`
    + `<defs><linearGradient id="lq${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs><rect x="0" y="24" width="320" height="76" fill="url(#lq${u})"/>`;
  let d = '', g = '';
  for (let r = 0; r < 2; r++) for (let c = 0; c < 16; c++) {
    const x0 = c * 20 + 2, y0 = 24 + r * 38 + 3;
    if (L.pw) for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) g += `M${(x0 + x * 3.2).toFixed(1)} ${y0 + y * 4}h2.6v3.4h-2.6z`;
    if (!on) continue; const rows = glyphRows(L, L.dd[(r ? 0x40 : 0) + ((c + L.shift) % 40)]);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) if ((rows[y] >> (4 - x)) & 1) d += `M${(x0 + x * 3.2).toFixed(1)} ${y0 + y * 4}h2.6v3.4h-2.6z`;
  }
  s += (g ? `<path d="${g}" fill="${ink}" opacity=".07"/>` : '') + (d ? `<path d="${d}" fill="${ink}"/>` : '') + `<path d="M8 24h90l-24 76h-66z" fill="#fff" opacity=".05"/>`;
  return s + (L.pw ? '' : `<text x="160" y="148" fill="#8a96a6" font-size="7" text-anchor="middle" font-family="monospace">not powered: VSS to GND, VDD to 5V</text>`);
};

// HC-SR04: same size, pins on the BOTTOM edge, crystal at the top, T / R marks, metal transducers with their mesh
NEWART.hcsr04 = t => {
  const st = devOf(t), u = t.id, a = st.echo ? 1 : .18, cy = -58;
  let s = a6defs(u) + a6board(u, -10, -106, 180, 116, 'blue', 5) + [[-1, -97], [161, -97], [-1, -8], [161, -8]].map(([x, y]) => a6hole(u, x, y, 3.6)).join('')
    + ['Vcc', 'Trig', 'Echo', 'Gnd'].map((n, i) => a6hdr(u, 50 + i * 20, 0) + lbl(50 + i * 20, -17, n, '#e8f1fb', 6)).join('');
  for (const [x, lab] of [[32, 'T'], [128, 'R']]) {
    s += `<circle cx="${x + 2}" cy="${cy + 2}" r="28" fill="#000" opacity=".25"/><circle cx="${x}" cy="${cy}" r="28" fill="url(#a6alu${u})" stroke="#5a6068" stroke-width="1.5"/><circle cx="${x}" cy="${cy}" r="22.5" fill="#1d1f23"/>`;
    let m = ''; for (let i = -7; i <= 7; i++) m += `M${x - 23} ${cy + i * 3.1}h46M${x + i * 3.1} ${cy - 23}v46`;
    s += `<clipPath id="hm${u}${lab}"><circle cx="${x}" cy="${cy}" r="21.5"/></clipPath><path d="${m}" stroke="#3d4047" stroke-width="1.2" clip-path="url(#hm${u}${lab})"/><circle cx="${x - 7}" cy="${cy - 8}" r="6" fill="#fff" opacity=".06"/>`;
  }
  s += `<rect x="62" y="-100" width="36" height="14" rx="7" fill="url(#a6cyl${u})" stroke="#6e7782"/>` + lbl(80, -90, '12.000', '#3c4148', 5) + lbl(70, -70, 'T', '#e8f1fb', 9) + lbl(90, -70, 'R', '#e8f1fb', 9) + lbl(80, -44, 'HC-SR04', '#d5e6fa', 6.5);
  s += `<g fill="none" stroke="#7fe6ff" stroke-width="2" opacity="${a}"><path d="M-6 -70a14 14 0 010 24"/><path d="M-12 -76a22 22 0 010 36"/></g>`;
  return s;
};

// MAX7219 8x8 (single): green board, white matrix on top, MAX7219 in its socket, IN pins on the bottom edge (same pin positions)
NEWART.max7219m1 = t => {
  const u = t.id; let s = a6defs(u) + a6board(u, -14, -150, 108, 162, 'green', 4)
    + ['VCC', 'GND', 'DIN', 'CS', 'CLK'].map((n, i) => a6hdr(u, i * 20, 0) + lbl(i * 20, -13, n, '#eefaf0', 5)).join('')
    + `<rect x="-6" y="-52" width="92" height="22" rx="2" fill="#15161a"/>` + a6ic(u, -2, -48, 84, 14, 12, 'MAX7219CNG', '')
    + a6res(u, -8, -24, 12, 6, '') + a6cap(u, 74, -24, 12, 6);
  const st = devOf(t), pw = devPw(t), col = SEGC[(t.attrs || {}).color] || SEGC.red, v = pw.on && st.c ? mxView(st.c[0]) : { rows: [0, 0, 0, 0, 0, 0, 0, 0], duty: 0, note: 'no power' };
  s += `<rect x="-12" y="-156" width="104" height="100" fill="#f1f1ec" stroke="#c9c9c2"/>`;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const on = (v.rows[r] >> (7 - c)) & 1, cx = (-12 + 13 * (c + .5)).toFixed(1), cy = (-156 + 12.5 * (r + .5)).toFixed(1);
    s += on ? `<circle cx="${cx}" cy="${cy}" r="5.6" fill="${col}" opacity="${(.25 * (.3 + .7 * v.duty)).toFixed(2)}"/><circle cx="${cx}" cy="${cy}" r="4.6" fill="${col}" opacity="${(.3 + .7 * v.duty).toFixed(2)}"/>` : `<circle cx="${cx}" cy="${cy}" r="4.6" fill="#dcdcd5" stroke="#b9b9b1" stroke-width=".7"/>`; }
  return s + (run && M ? svState(t, 40, -168, v.note) : '');
};

// ULN2003 board: the 4 LEDs are red ones (dull red when off)
NEWART.stepper = t => OLD.stepper(t, devPw(t)).replace(/fill="#d9dde2" opacity="0\.55" stroke="#aab1b8"/g, 'fill="#b8322d" opacity=".55" stroke="#7d1e1b"');
// IRLZ44N: only the part number and a lot code on the body (no "N-MOSFET 55V", no G D S letters)
NEWART.irlz44n = t => OLD.irlz44n(t, devPw(t)).replace(/(<text[^>]*>)N-MOSFET 55V<\/text>/, '$1 8C   4K21</text>').replace(/<text[^>]*>[GDS]<\/text>/g, '');
// LED: as now, with the anode (right) leg longer and the flat edge on the cathode side
NEWART.led = t => {
  const a = t.attrs || {}, f = netf(), b = ledB(f, t), c = LC[a.color] || LC.red;
  return `<line x1="0" y1="30" x2="0" y2="60" stroke="#aab" stroke-width="2"/><line x1="20" y1="30" x2="20" y2="74" stroke="#aab" stroke-width="2"/>${b ? `<circle cx="10" cy="14" r="32" fill="${c}" opacity="${.35 * b}"/>` : ''}`
    + `<path d="M-8 30V10a18 18 0 0 1 36 0V30z" fill="${c}" fill-opacity="${b ? .55 + .45 * b : .4}" stroke="#0006"/><path d="M-2 28V8h6l2 4v16zM14 28V10h4v18z" fill="#00000025"/><ellipse cx="2" cy="4" rx="3.5" ry="9" fill="#fff" opacity=".3"/>`
    + `<path d="M-9 28H32v5H-9z" fill="${c}" fill-opacity="${b ? 1 : .5}"/>`;
};
NEWART.rgb = t => rgbSvg(t).replace('M20 -16V0', 'M20 -16V12');
NEWART.buzz = t => buzzSvg(t).replace(/y="-4"/, 'y="18"') + `<path d="M-6 -22h8M-2 -26v8" stroke="#cfd3d8" stroke-width="1.8"/>`;
})();
// pH signal board (current size): a silver BNC socket, the amplifier chip and its parts on the black board; probe and beaker as before
NEWART.phsensor = t => {
  const u = t.id, old = OLD.phsensor(t, devPw(t));
  const add = a6defs(u) + `<rect x="-1" y="-110" width="34" height="16" rx="2" fill="url(#a6tin${u})" stroke="#6b737b"/><rect x="3" y="-128" width="26" height="20" rx="2" fill="url(#a7metal${u})" stroke="#6b737b"/><rect x="-1" y="-114" width="34" height="5" rx="1" fill="url(#a7metal${u})" stroke="#6b737b"/><circle cx="2" cy="-121" r="2.2" fill="#bfc5cb" stroke="#6b737b"/><circle cx="30" cy="-121" r="2.2" fill="#bfc5cb" stroke="#6b737b"/>`
    + a6ic(u, -12, -66, 26, 14, 4, '', '') + a6sot(u, 24, -64, true, '') + a6res(u, -12, -44, 10, 5, '') + a6res(u, 2, -44, 10, 5, '') + a6smdcap(u, 34, -42, 7);
  return old.replace(/<rect x="2" y="-122"[^>]*\/><circle cx="16" cy="-111"[^>]*\/><circle cx="16" cy="-111"[^>]*\/>/, '') + add;
};

// SD card module (Catalex "Micro SD Card Adapter") and W25QXX flash module, copied from close photos of the real boards.
(() => {
const silk = (x, y, t, sz, anc, rot) => `<text x="${x}" y="${y}" fill="#eef4ff" font-size="${sz || 5.4}" text-anchor="${anc || 'middle'}" font-family="Arial, Helvetica, sans-serif" font-weight="700"${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''}>${t}</text>`;
const npHole = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r + 2.2}" fill="none" stroke="#eef4ff" stroke-width="1.3" opacity=".9"/><circle cx="${x}" cy="${y}" r="${r}" fill="#f4f6f4"/><circle cx="${x + .8}" cy="${y + 1}" r="${r * .8}" fill="#d9dcd9"/>`;
// a header pin standing up out of the board's top edge: black plastic spacer on the board, the gold pin going up past the edge
const pinUp = (u, x, yTop) => `<rect x="${x - 1.8}" y="${yTop - 22}" width="3.6" height="24" fill="url(#a7auh${u})"/><rect x="${x - 1.8}" y="${yTop - 22}" width="3.6" height="2.5" fill="#fff" opacity=".4"/>`;
// a SOIC with a visible body thickness (side face), leads bent down to the board
const soic = (u, x, y, w, h, n, l1, l2) => a6ic(u, x, y, w, h, n, l1, l2) + `<rect x="${x}" y="${y + h - 2.2}" width="${w}" height="2.2" fill="#000" opacity=".45"/>`;

// ---- micro SD module: header (GND VCC MISO MOSI SCK CS) on the top edge, buffer chip and regulator, metal socket with the card at the bottom
NEWPINS.sdcard = { GND: [0, 0], VCC: [20, 0], DO: [40, 0], DI: [60, 0], CLK: [80, 0], CS: [100, 0] };
NEWART.sdcard = t => {
  const u = t.id, W = 156, H = 226, x0 = 50 - W / 2, y0 = 10;
  let s = a6defs(u) + `<defs><linearGradient id="sk${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3f5f7"/><stop offset=".45" stop-color="#c9ced3"/><stop offset=".55" stop-color="#e3e7ea"/><stop offset="1" stop-color="#9aa1a8"/></linearGradient></defs>`
    + a6board(u, x0, y0, W, H, 'blue', 5) + npHole(x0 + 10, y0 + 10, 4) + npHole(x0 + W - 10, y0 + 10, 4) + npHole(x0 + 10, y0 + H - 10, 4) + npHole(x0 + W - 10, y0 + H - 10, 4);
  // the right-angle header lying along the top edge, its pins pointing up out of the board
  s += [0, 20, 40, 60, 80, 100].map(x => pinUp(u, x, y0 + 6)).join('') + `<rect x="-11" y="${y0 + 4}" width="122" height="15" rx="1.5" fill="#17181b"/><rect x="-11" y="${y0 + 4}" width="122" height="3" fill="#fff" opacity=".12"/>`
    + ['GND', 'VCC', 'MISO', 'MOSI', 'SCK', 'CS'].map((n, i) => silk(i * 20, y0 + 28, n, 5.2)).join('') + silk(x0 + W - 6, y0 + 30, 'J2', 5.6, 'end');
  // U1 74LVC125A (SOIC-14), U AMS1117-3.3 (SOT-223), R1-R4, C1-C4
  s += soic(u, -2, y0 + 44, 46, 20, 7, 'LVC125A', '') + silk(20, y0 + 40, 'U1', 5.4) + a6dpak(u, 62, y0 + 52, 36, 18, '1117', 3) + silk(80, y0 + 40, 'U', 5.4)
    + [[x0 + 14, y0 + 46, 'R2'], [x0 + 14, y0 + 58, 'R3'], [x0 + W - 24, y0 + 46, 'R1'], [x0 + W - 24, y0 + 58, 'R4']].map(([x, y, n]) => a6res(u, x, y, 12, 6, '') + silk(x + 6, y - 2, n, 4.4)).join('')
    + [[x0 + 14, y0 + 80, 'C4'], [x0 + 32, y0 + 80, 'C3'], [x0 + W - 28, y0 + 80, 'C2'], [x0 + W - 46, y0 + 80, 'C1']].map(([x, y, n]) => a6cap(u, x, y, 12, 6) + silk(x + 6, y - 3, n, 4.4)).join('');
  // the push-push micro SD socket: stamped metal shell, side tabs, contact comb at the back, the slot on the bottom edge with the card sticking out
  const sx = 50 - 52, sy = y0 + 104, sw = 104, sh = 108;
  s += `<rect x="${sx + 3}" y="${sy + 4}" width="${sw}" height="${sh}" rx="3" fill="#000" opacity=".25"/>`
    + `<rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="3" fill="url(#sk${u})" stroke="#7a8188"/>`
    + `<rect x="${sx + 6}" y="${sy + 8}" width="${sw - 12}" height="${sh - 22}" rx="2" fill="none" stroke="#8b9198" stroke-width="1"/><path d="M${sx + 10} ${sy + 16}h${sw - 20}M${sx + 10} ${sy + 22}h${sw - 20}" stroke="#ffffff" stroke-opacity=".6" stroke-width="1"/>`
    + `<path d="M${sx + 30} ${sy + 40}h44v18h-44z" fill="none" stroke="#9aa1a8" stroke-width="1"/>` + silk(50, sy + 52, 'PUSH', 6.5).replace('#eef4ff', '#8b9198')
    + [0, 1].map(k => `<rect x="${k ? sx + sw : sx - 6}" y="${sy + 12}" width="6" height="14" fill="url(#a6tin${u})" stroke="#7a8188" stroke-width=".6"/><rect x="${k ? sx + sw : sx - 6}" y="${sy + sh - 30}" width="6" height="14" fill="url(#a6tin${u})" stroke="#7a8188" stroke-width=".6"/>`).join('')
    + [...Array(8)].map((_, i) => `<rect x="${sx + 14 + i * 10}" y="${sy - 7}" width="5" height="8" fill="url(#a6tin${u})" stroke="#7a8188" stroke-width=".5"/>`).join('')
    + `<rect x="${sx + 8}" y="${sy + sh - 6}" width="${sw - 16}" height="7" fill="#1a1b1e"/>`
    + `<path d="M${sx + 14} ${sy + sh - 2}h${sw - 28}v24l-6 6h${-(sw - 40)}l-6 -6z" fill="#202226" stroke="#000"/><path d="M${sx + 16} ${sy + sh + 1}h${sw - 32}" stroke="#ffffff" stroke-opacity=".15" stroke-width="2"/>`
    + `<text x="50" y="${sy + sh + 16}" fill="#d8dce2" font-size="7" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">micro ${((t.attrs || {}).type || 'SDHC 4 GB').replace(' ', '')}</text>`
    + silk(sx - 8, sy + 70, 'J1', 5.6, 'end');
  const st = devOf(t), pw = devPw(t);
  return s + (run && M ? svState(t, 50, -30, pw.on ? (st.ready ? 'ready' : st.spi ? 'idle (init)' : 'SD mode') + ' · R ' + st.nr + ' W ' + st.nw : 'no power') : '');
};

// ---- W25QXX module (14.5 x 16 mm blue board): VCC CS DO GND CLK DI down the left edge, labels turned on their side, SOIC-8 chip, LED, 10k, capacitor
NEWPINS.w25q = { VCC: [0, 0], CS: [0, 20], DO: [0, 40], GND: [0, 60], CLK: [0, 80], DI: [0, 100] };
NEWART.w25q = t => {
  const u = t.id, pw = devPw(t), x0 = -11, y0 = -13, W = 114, H = 126;
  let s = a6defs(u) + a6board(u, x0, y0, W, H, 'blue', 4);
  s += ['VCC', 'CS', 'DO', 'GND', 'CLK', 'DI'].map((n, i) => a6pad(u, 0, i * 20, false, i == 5) + a6hdr(u, 0, i * 20) + silk(18, i * 20 + 2, n, 9, 'middle', -90)).join('');
  s += `<g transform="translate(78 64) rotate(90)">${soic(u, -22, -20, 44, 34, 4, ((t.attrs || {}).model || 'W25Q32') + 'JV', 'SIQ  2618')}</g>`
    + a6led(u, 36, 6, 12, 7, '#ffffff', pw.on) + `<rect x="36" y="6" width="12" height="7" rx="1" fill="#f6f2e6" opacity="${pw.on ? .3 : .85}"/>`
    + a6res(u, 62, 5, 16, 8, '103') + a6cap(u, 66, 22, 16, 9);
  s += silk(62, 108, 'W25QXX', 12, 'middle');
  return s;
};
})();

(() => {
NEWART.bme280 = t => OLD.bme280(t, devPw(t)).replace(/#2c62b8/g, '#7a3aa0').replace(/#1d4690/g, '#55267a');
NEWART.bh1750 = t => OLD.bh1750(t, devPw(t)).replace(/#7a3aa0/g, '#2f78dc').replace(/#55267a/g, '#1b4f9f').replace(/#d8c8e8/g, '#dce8f8');
})();

// ---- install: the new drawings, then the boxes measured from them (selection and placement use the box)
for (const [ty, fn] of Object.entries(NEWART)) { if (!D[ty]) continue; if (I2CD[ty] && I2CD[ty].svg && I2CD[ty].pins) I2CD[ty].svg = (p, pw) => { PW0 = pw || null; try { return fn(p) } finally { PW0 = null } }; else DEVDRAW[ty] = fn; }
for (const [ty, pins] of Object.entries(NEWPINS)) { D[ty].pins = pins; if (I2CD[ty]) I2CD[ty].pins = pins; }
const BOX = {dht11:[-21,-133,113,143],dht22:[-25,-177,121,187],btn:[-10,-10,80,62],sw:[-22,-47,84,57],hc595:[-11,-16,165,127],mcp3008:[-11,-16,165,103],la:[-13,-15,105,201],dso:[-17,-15,145,117],cro:[-17,-15,125,117],ldr:[-17,-13,98,168],pir:[-33,-13,110,134],tft7735:[-15,-15,178,227],tft9341:[-15,-15,178,259],lcd:[-27,-15,378,171],hcsr04:[-15,-109,192,128],max7219m1:[-17,-159,118,180],bme280:[-23,-17,146,178],bh1750:[-23,-17,126,148],stepper:[-17,-50,324,194],irlz44n:[-10,-91,60,101],led:[-12,-11,47,88],rgb:[-10,-59,80,74],buzz:[-19,-65,58,91],phsensor:[-27,-255,188,265],sdcard:[-31,-10,166,263],w25q:[-14,-16,124,139]};
for (const [ty, b] of Object.entries(BOX)) { if (!D[ty]) continue; D[ty].box = b; if (I2CD[ty]) I2CD[ty].box = b; }
})();
