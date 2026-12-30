// ===== Machine blocks, 1: the lift (30 Dec 2026, from the approved lift preview: a real building section, the shaft, the car, the machine room).
// A block is a piece of a machine that a student places in the circuit like a part, and that real parts work: it has no pins of its own.
// The lift block is the building section with 2-8 floors, the shaft, the car on its guide rails, the counterweight, the landing door frames,
// and the hoist drum in the machine room. It is moved by a motor part in the same circuit (a NEMA 17 on an A4988, a 28BYJ-48 on its ULN2003, the
// JGB37-520 or a DC motor on a driver): the drum winds the rope, so the car goes up and down by the drum's turns x its circumference. A servo in
// the circuit can work the car door (its angle opens the door). Floor sensors are real parts too: a lever limit switch set to "moved by the lift"
// is pressed by the car's cam at its floor (any number of them, at any floor). Every part keeps its own artwork; the block draws under them.
// The model: no rope stretch, no slip, the car follows the drum exactly; past the pit buffer or the overhead the car stops (the motor stalls)
// and a warning says so; moving with the car door open is reported (a real lift's door lock forbids it).
const LIFT = { F: 300, B0: -200, S0: 0, S1: 420, B1: 490, X0: 132, X1: 352, H: 230, PIT: 130 };
// what turns the drum: each motor's whole turns so far (signed), and where its shaft is on its own drawing (for the belt to the drum)
const LIFT_MOT = {
  nema17: { rev: (m, s) => (s.pos || 0) / 3200, shaft: [30, -112], name: 'NEMA 17 stepper' },
  stepper: { rev: (m, s) => (s.pos || 0) / 4096, name: '28BYJ-48 stepper' },
  jgb37: { rev: (m, s) => { motAdvance(jgbP(m), s, devNow()); return (s.deg || 0) / 360 }, name: 'JGB37-520 gear motor' },
  dcmotor: { rev: (m, s) => { motAdvance(m, s, devNow()); return (s.deg || 0) / 360 }, name: 'DC motor' }
};
const liftN = p => clamp(Math.round(sv(p, 'floors', 4)), 2, 8);
const liftFl = k => k == 0 ? 'G' : String(k);
function liftMotor(p) { const a = (p.attrs || {}).motor || 'auto'; if (a != 'auto') { const m = parts.find(q => q.id == a); return m && LIFT_MOT[m.type] ? m : null } return parts.find(q => LIFT_MOT[q.type]) || null }
function liftServo(p) { const a = (p.attrs || {}).door || 'auto'; if (a == 'none') return null; if (a != 'auto') { const s = parts.find(q => q.id == a); return s && s.type == 'servo' ? s : null } return parts.find(q => q.type == 'servo') || null }
// where the car is (mm above the ground floor), from the motor's turns; the car stops at the buffers (the drum then slips past: the motor stalls)
function liftCar(p) {
  const st = devOf(p), m = liftMotor(p), n = liftN(p), fh = sv(p, 'floorh', 250), lo = -25, hi = (n - 1) * fh + 25;
  if (st.off == null) st.off = 0;
  let car = st.car || 0;
  if (m) {
    const r = LIFT_MOT[m.type].rev(m, devOf(m)) * ((p.attrs || {}).reverse == 'yes' ? -1 : 1);
    car = r * Math.PI * sv(p, 'drum', 40) + st.off;
    if (car < lo) { st.off += lo - car; car = lo; st.hit = 'pit' } else if (car > hi) { st.off -= car - hi; car = hi; st.hit = 'top' } else st.hit = null;
    st.rev = r;
  }
  st.car = car; return car;
}
function liftDoor(p) { const s = liftServo(p); if (!s) return 0; const a = devOf(s).angle ?? 90, c = sv(p, 'dclose', 0), o = sv(p, 'dopen', 180); return clamp((a - c) / ((o - c) || 1), 0, 1) }
// for a floor sensor: how far the car's cam is from floor k's sensing point (mm), or null when that lift is not there
function liftFloorDist(id, k) { const p = parts.find(q => q.id == id) || parts.find(q => q.type == 'lift'); if (!p) return null; const car = liftCar(p); return Math.abs(car - clamp(k, 0, liftN(p) - 1) * sv(p, 'floorh', 250)) }
const liftWhere = (p, car) => { const fh = sv(p, 'floorh', 250), k = car / fh, r = Math.round(k); return Math.abs(car - r * fh) < 3 ? 'at floor ' + liftFl(r) : 'between ' + liftFl(Math.floor(k)) + ' and ' + liftFl(Math.ceil(k)) };
regSensor('lift', {
  name: 'Lift (elevator)', vmin: 0, vmax: 99, group: 'Machines', pos: [300, 300], under: 1,
  attrs: { floors: '4', motor: 'auto', drum: '40', floorh: '250', reverse: 'no', door: 'auto', dclose: '0', dopen: '180' },
  state: () => ({ car: 0, off: 0, t: null, v: 0, hit: null, rev: 0 }),
  tick(p, st, t) {
    if (!M) return; const prev = st.car, car = liftCar(p);
    let vi = 0; if (st.t != null && t > st.t) { vi = (car - prev) / (t - st.t); st.v = st.v * 0.7 + 0.3 * vi } st.t = t;   // vi: this tick's speed, v: smoothed (for the drawing)
    if (st.hit == 'pit') mwarn(p, st, 'pit', 'the car ran down onto the pit buffer: the motor kept turning after the ground floor. Stop it at the ground floor switch.');
    if (st.hit == 'top') mwarn(p, st, 'top', 'the car ran up to the overhead stop: the motor kept turning after the top floor. Stop it at the top floor switch.');
    if (Math.abs(vi) > 5 && liftDoor(p) > 0.25) mwarn(p, st, 'door', 'the car moved with its door open (' + Math.round(liftDoor(p) * 100) + ' % open). Close the door before you start the motor: a real lift\'s door lock does not let it move.');
  },
  moving: (p, st) => Math.abs(st.v || 0) > 1,
  ins: p => {
    const mots = parts.filter(q => LIFT_MOT[q.type]).map(q => [q.id, q.id + ' (' + LIFT_MOT[q.type].name + ')']), svs = parts.filter(q => q.type == 'servo').map(q => [q.id, q.id]);
    return `<span>floors</span>${svSel(p, 'floors', [2, 3, 4, 5, 6, 7, 8].map(n => [String(n), n + ' floors (G' + (n > 1 ? ' to ' + (n - 1) : '') + ')']), '4')}`
      + `<span>hoist motor</span>${svSel(p, 'motor', [['auto', 'the first motor in the circuit'], ...mots], 'auto')}` + numIn(p, 'drum', 'drum diameter', 10, 200, 1, 40, 'mm')
      + `<span>direction</span>${svSel(p, 'reverse', [['no', 'motor forwards = car up'], ['yes', 'motor forwards = car down']], 'no')}` + numIn(p, 'floorh', 'floor height', 100, 3000, 10, 250, 'mm')
      + `<span>car door</span>${svSel(p, 'door', [['auto', 'the first servo in the circuit'], ['none', 'no door motor'], ...svs], 'auto')}` + numIn(p, 'dclose', 'servo angle: door closed', 0, 180, 1, 0, '°') + numIn(p, 'dopen', 'servo angle: door open', 0, 180, 1, 180, '°')
      + `<span>The block has no pins: real parts work it. The hoist motor turns the drum (car travel = turns x drum diameter x pi). A lever limit switch set to "moved by the lift" is pressed by the car at its floor; put one at each floor you want to sense (several at one floor are fine). A pushbutton by each landing is a call button. The car starts at the ground floor.</span>`;
  },
  svg: p => liftSvg(p),
  box: [-240, -1380, 770, 1600], pins: {},
  boxOf: p => { const n = liftN(p), roof = -(n - 1) * LIFT.F - 760 - 30; return [-240, roof, 770, LIFT.PIT + 90 - roof] },   // the box grows with the floors (draw.js) cat: 'Lift (elevator): building, shaft, car and hoist drum, 2-8 floors', wk: 'board-lift'
});
D.lift.under = 1;   // drawn under the wires and every other part (draw.js)
D.lift.boxOf = p => { const n = liftN(p), roof = -(n - 1) * LIFT.F - 760 - 30; return [-240, roof, 770, LIFT.PIT + 90 - roof] };   // the box grows with the floors (draw.js)
// the drawing: the building section (walls, slabs, landings), the shaft with rails and pit, the car, the counterweight, ropes, the machine room
function liftSvg(p) {
  const L = LIFT, n = liftN(p), F = L.F, fh = sv(p, 'floorh', 250), ppm = F / fh, st = devOf(p), car = run && M ? liftCar(p) : (st.car || 0), door = liftDoor(p), u = p.id;
  const fy = k => -k * F, MR = -(n - 1) * F - 300, ROOF = MR - 460, PIT = L.PIT, f = v => (+v).toFixed(1);
  const cy1 = -car * ppm, cy0 = cy1 - L.H, travel = (n - 1) * F;
  let g = `<defs><linearGradient id="lSV${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d969f"/><stop offset=".18" stop-color="#d9dee3"/><stop offset=".42" stop-color="#f7f9fa"/><stop offset=".7" stop-color="#bfc6cd"/><stop offset="1" stop-color="#7c858e"/></linearGradient>`
    + `<linearGradient id="lSH${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f6f8"/><stop offset=".5" stop-color="#c3cad1"/><stop offset="1" stop-color="#8f98a1"/></linearGradient>`
    + `<linearGradient id="lCo${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9ced3"/><stop offset="1" stop-color="#b3b9bf"/></linearGradient>`
    + `<linearGradient id="lSf${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4b525a"/><stop offset=".5" stop-color="#5d656e"/><stop offset="1" stop-color="#454c54"/></linearGradient>`
    + `<linearGradient id="lWa${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3efe8"/><stop offset="1" stop-color="#e6e0d6"/></linearGradient>`
    + `<linearGradient id="lCa${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9aa3ac"/><stop offset=".2" stop-color="#dfe4e8"/><stop offset=".5" stop-color="#f6f8f9"/><stop offset=".8" stop-color="#cfd5db"/><stop offset="1" stop-color="#8f98a1"/></linearGradient>`
    + `<linearGradient id="lCb${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff8e1"/><stop offset="1" stop-color="#f3e6bf"/></linearGradient>`
    + `<radialGradient id="lDr${u}" cx=".38" cy=".35" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#c6cdd3"/><stop offset="1" stop-color="#78818a"/></radialGradient>`
    + `<pattern id="lGa${u}" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="#e7eaed"/><path d="M0 4h18M3 12h12" stroke="#dfe3e7" stroke-width="2"/></pattern>`
    + `<pattern id="lBr${u}" width="40" height="20" patternUnits="userSpaceOnUse"><rect width="40" height="20" fill="#cbd0d5"/><path d="M0 0.5H40M0 10.5H40M20 0V10M0 10V20M40 10V20" stroke="#b8bec4" stroke-width="1"/></pattern></defs>`;
  const T = (x, y, s, sz, c, w, a) => `<text x="${f(x)}" y="${f(y)}" fill="${c}" font-size="${sz}" font-weight="${w || 600}" text-anchor="${a || 'start'}" font-family="Inter, Arial, sans-serif">${s}</text>`;
  // ground, building shell, shaft, machine room, landings
  g += `<rect x="${L.B0 - 40}" y="${18}" width="${L.B1 - L.B0 + 80}" height="${PIT + 50 - 18 + 18}" fill="#a8a29e"/><path d="M${L.B0 - 60} 18H${L.B1 + 60}" stroke="#78716c" stroke-width="3"/>`
    + `<rect x="${L.B0}" y="${ROOF}" width="${L.B1 - L.B0}" height="${18 - ROOF}" fill="url(#lBr${u})"/>`
    + `<rect x="${L.S0}" y="${MR + 18}" width="${L.S1 - L.S0}" height="${PIT - MR - 18}" fill="url(#lSf${u})"/>`
    + `<rect x="${L.B0 + 16}" y="${ROOF + 18}" width="${L.B1 - L.B0 - 32}" height="${MR - ROOF - 18}" fill="#f3f4f6"/>` + T(L.B1 - 30, ROOF + 44, 'machine room', 14, '#64748b', 700, 'end')
    + `<rect x="${L.B0 + 28}" y="${ROOF + 60}" width="390" height="${MR - ROOF - 90}" rx="6" fill="#c9d0d7" stroke="#8b96a1"/><rect x="${L.B0 + 36}" y="${ROOF + 68}" width="374" height="${MR - ROOF - 106}" rx="3" fill="url(#lGa${u})"/>` + T(L.B0 + 44, MR - 44, 'lift controller', 12, '#64748b');
  for (let k = n - 1; k >= 0; k--) {
    const y = fy(k), top = k == n - 1 ? MR + 18 : fy(k + 1) + 18;
    g += `<rect x="${L.B0 + 16}" y="${top}" width="${L.S0 - L.B0 - 28}" height="${y - top}" fill="url(#lWa${u})"/>` + T(L.B0 + 30, y - 200, liftFl(k), 54, '#cbd5e1', 800) + T(L.B0 + 30, y - 178, k == 0 ? 'ground floor' : 'floor ' + k, 12.5, '#94a3b8')
      + `<rect x="${L.S0 - 14}" y="${y - 210}" width="14" height="210" fill="url(#lSV${u})" stroke="#6f7880"/>`
      + `<rect x="${L.B0 + 48}" y="${y - 146}" width="104" height="92" rx="6" fill="url(#lSH${u})" stroke="#8b949c"/>` + T(L.B0 + 100, y - 152, 'call', 11, '#94a3b8', 600, 'middle');
  }
  for (let k = 0; k < n; k++) g += `<rect x="${L.B0}" y="${fy(k)}" width="${L.S0 - L.B0}" height="18" fill="url(#lCo${u})"/><rect x="${L.S1}" y="${fy(k)}" width="${L.B1 - L.S1}" height="18" fill="url(#lCo${u})"/>`;
  g += `<rect x="${L.B0}" y="${MR}" width="${L.B1 - L.B0}" height="18" fill="url(#lCo${u})"/><rect x="${L.B0 - 10}" y="${ROOF - 14}" width="${L.B1 - L.B0 + 20}" height="18" fill="#9aa1a8"/>`
    + `<rect x="${L.B0}" y="${ROOF}" width="16" height="${18 - ROOF}" fill="url(#lCo${u})"/><rect x="${L.B1 - 16}" y="${ROOF}" width="16" height="${18 - ROOF}" fill="url(#lCo${u})"/>`
    + `<rect x="${L.S0 - 6}" y="${MR}" width="6" height="${PIT - MR}" fill="#9aa1a8"/><rect x="${L.S1}" y="${MR}" width="6" height="${PIT - MR}" fill="#9aa1a8"/><rect x="${L.S0}" y="${PIT}" width="${L.S1 - L.S0}" height="16" fill="#8a8f95"/>`;
  // guide rails, brackets, pit buffers
  for (const x of [L.X0 - 8, L.X1 + 2, 390, 410]) g += `<rect x="${x}" y="${MR + 18}" width="6" height="${PIT - MR - 18}" fill="url(#lSV${u})"/>`;
  for (let y = MR + 80; y < PIT; y += 160) for (const x of [L.X0 - 10, L.X1, 388, 408]) g += `<rect x="${x}" y="${y}" width="10" height="8" fill="#6f7880"/>`;
  for (const x of [L.X0 + 60, L.X1 - 60, 400]) g += `<rect x="${x - 10}" y="${PIT - 40}" width="20" height="40" fill="#facc15" stroke="#854d0e"/>`;
  g += '<!--~-->';   // what moves (the car, the counterweight, the ropes, the drum) is its own layer: only it is rebuilt while the car moves
  // the car: sling, cab, car doors (they slide open with the door servo), the floor indicator, the cam on its left side that presses floor switches
  const cx0 = L.X0, cx1 = L.X1, cabW = cx1 - cx0 - 28, pw = 26 + (1 - door) * (cabW / 2 - 26), cw = cabW / 2;
  g += `<rect x="${cx0 - 4}" y="${f(cy0 - 14)}" width="${cx1 - cx0 + 8}" height="14" fill="#475569"/><rect x="${cx0 - 4}" y="${f(cy1)}" width="${cx1 - cx0 + 8}" height="16" fill="#475569"/>`
    + `<rect x="${cx0}" y="${f(cy0)}" width="${cx1 - cx0}" height="${L.H}" fill="url(#lCa${u})" stroke="#6f7880" stroke-width="1.5"/>`
    + `<rect x="${cx0 + 14}" y="${f(cy0 + 18)}" width="${cabW}" height="${L.H - 22}" fill="url(#lCb${u})" stroke="#a8a29e"/>`
    + `<rect x="${cx0 + 30}" y="${f(cy0 + 30)}" width="40" height="8" rx="2" fill="#fde68a"/><rect x="${cx1 - 70}" y="${f(cy0 + 30)}" width="40" height="8" rx="2" fill="#fde68a"/>`
    + `<rect x="${cx0 + 14}" y="${f(cy0 + 18)}" width="${f(pw)}" height="${L.H - 22}" fill="url(#lSV${u})" stroke="#6f7880"/><rect x="${f(cx1 - 14 - pw)}" y="${f(cy0 + 18)}" width="${f(pw)}" height="${L.H - 22}" fill="url(#lSV${u})" stroke="#6f7880"/>`
    + (door < 0.05 ? `<path d="M${cx0 + 14 + cw} ${f(cy0 + 18)}v${L.H - 22}" stroke="#4b5563" stroke-width="1.5"/>` : '')
    + `<rect x="${cx0 + 14 + cw - 24}" y="${f(cy0 + 2)}" width="48" height="13" rx="2" fill="#111827"/>` + T(cx0 + 14 + cw, cy0 + 12, liftFl(clamp(Math.round(car / fh), 0, n - 1)), 10, '#f87171', 800, 'middle')
    + `<path d="M${cx0 - 2} ${f(cy1 - 30)}l-50 -24v-36l50 -24z" fill="#94a3b8" stroke="#475569" opacity=".95"/>`
    + `<rect x="${cx1 - 70}" y="${f(cy0 - 30)}" width="46" height="16" rx="2" fill="#334155"/>` + T(cx1 - 47, cy0 - 19, 'door', 8, '#cbd5e1', 600, 'middle');
  // counterweight (it goes down while the car goes up), ropes, the drum and its stand, the deflector sheave
  const DR = 58, DRUM = [280, MR - 232], DEF = [400, MR - 120], cwB = PIT - 30 - (travel - (cy1 < 0 ? -cy1 : 0)), cwT = cwB - 150, CX = (cx0 + cx1) / 2;
  g += `<rect x="378" y="${f(cwT)}" width="44" height="150" rx="3" fill="#57534e" stroke="#292524"/>` + [1, 2, 3, 4].map(i => `<path d="M378 ${f(cwT + i * 30)}h44" stroke="#292524"/>`).join('')
    + `<path d="M${CX - 4} ${f(cy0 - 14)}V${DRUM[1] + 20}M${CX + 4} ${f(cy0 - 14)}V${DRUM[1] + 20}" stroke="#1f2937" stroke-width="2.5"/>`
    + `<path d="M400 ${f(cwT)}V${DEF[1]}" stroke="#1f2937" stroke-width="2.5"/><path d="M${DRUM[0] + DR - 2} ${DRUM[1]}L${DEF[0] + 16} ${DEF[1] - 12}" stroke="#1f2937" stroke-width="2.5"/>`
    + `<path d="M${DRUM[0] - 40} ${MR}L${DRUM[0] - 16} ${DRUM[1]}H${DRUM[0] + 16}L${DRUM[0] + 40} ${MR}Z" fill="url(#lSH${u})" stroke="#6f7880"/>`;
  // the belt from the hoist motor's shaft to the drum (when the motor sits close enough, and its drawing has a shaft point)
  const m = liftMotor(p);
  if (m && LIFT_MOT[m.type].shaft && !m.rot) {
    const [sx, sy] = LIFT_MOT[m.type].shaft, mx = m.x + sx - p.x, my = m.y + sy - p.y;
    if (Math.hypot(mx - DRUM[0], my - DRUM[1]) < 700) g += `<path d="M${f(mx)} ${f(my - 22)}L${DRUM[0]} ${DRUM[1] - DR}M${f(mx)} ${f(my + 22)}L${DRUM[0]} ${DRUM[1] + DR}" stroke="#15191d" stroke-width="8"/>`;
  }
  const ang = (st.rev || 0) * 360 * ((p.attrs || {}).reverse == 'yes' ? -1 : 1);
  g += `<circle cx="${DRUM[0]}" cy="${DRUM[1]}" r="${DR}" fill="url(#lDr${u})" stroke="#5f6870" stroke-width="2"/><g transform="rotate(${f(-ang)} ${DRUM[0]} ${DRUM[1]})">`
    + [0, 60, 120, 180, 240, 300].map(a => `<path d="M${DRUM[0]} ${DRUM[1]}L${f(DRUM[0] + 50 * Math.cos(a * Math.PI / 180))} ${f(DRUM[1] + 50 * Math.sin(a * Math.PI / 180))}" stroke="#6b747c" stroke-width="3" opacity=".55"/>`).join('') + `</g><circle cx="${DRUM[0]}" cy="${DRUM[1]}" r="9" fill="#4b545c"/>`
    + `<circle cx="${DEF[0]}" cy="${DEF[1]}" r="22" fill="url(#lDr${u})" stroke="#5f6870" stroke-width="1.5"/><circle cx="${DEF[0]}" cy="${DEF[1]}" r="5" fill="#4b545c"/><path d="M${DEF[0]} ${DEF[1]}V${MR}" stroke="#8f98a1" stroke-width="6"/>`;
  g += T((L.B0 + L.B1) / 2, PIT + 64, p.id + ' · ' + n + '-floor lift' + (m ? ' · hoist: ' + m.id : ' · no hoist motor yet') + ' · door: ' + (liftServo(p) ? liftServo(p).id : 'none'), 14, '#475569', 600, 'middle');
  if (run && M) g += svState(p, CX, PIT + 30, 'car ' + liftWhere(p, car) + ' · door ' + (door > 0.9 ? 'open' : door < 0.05 ? 'closed' : Math.round(door * 100) + ' % open'));
  return g;
}
