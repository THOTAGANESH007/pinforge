'use strict';
/* Diagrams for lesson articles, drawn as SVG from a few lines of plain text in a fenced block:
     ```wave       signals over time (optional animation)      ```timeline   what runs when (bars on a time axis)
     ```packet     a transfer, field by field (I2C, UART, SPI)  ```flow       boxes and arrows (flowcharts, clock paths, state machines)
     ```schematic  a small circuit on a grid                    ```levels     voltage bands
     ```formula    a formula with a real fraction bar
   Every word is escaped; colours come from the site's theme variables (light and dark), so no style is baked in.
   Any block may start with "@caption text"; it becomes the figure caption and the picture's text description. */

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = n => Math.round(n * 10) / 10;
const tw = (s, fs = 13) => String(s).length * fs * 0.56;          // text width estimate (Inter)
const KINDS = ['wave', 'timeline', 'packet', 'flow', 'schematic', 'levels', 'formula'];

// "@caption ..." and other "@key value" options, then the remaining lines
function opts(lines) {
  const o = {}, body = [];
  for (const raw of lines) {
    const l = raw.replace(/\s+$/, '');
    const m = l.match(/^@(\w+)\s*(.*)$/);
    if (m) o[m[1]] = m[2].trim(); else if (l.trim()) body.push(l);
  }
  return { o, body };
}
// quoted strings: "a b" -> a b ; returns [text, rest]
function quoted(s) { const m = String(s).match(/"([^"]*)"/); return m ? [m[1], s.replace(m[0], '').trim()] : ['', s.trim()]; }
function text(x, y, s, cls = 'dg-tx', anchor = 'start', extra = '') {
  const lines = String(s).split('\\n');
  if (lines.length === 1) return `<text x="${r1(x)}" y="${r1(y)}" class="${cls}" text-anchor="${anchor}"${extra}>${esc(s)}</text>`;
  const lh = cls.includes('sm') ? 15 : 17, y0 = y - (lines.length - 1) * lh / 2;
  return `<text x="${r1(x)}" y="${r1(y0)}" class="${cls}" text-anchor="${anchor}"${extra}>` +
    lines.map((t, i) => `<tspan x="${r1(x)}" dy="${i ? lh : 0}">${esc(t)}</tspan>`).join('') + '</text>';
}
function figure(kind, W, H, inner, o, desc, extra = '') {
  const cap = o.caption || '';
  const label = cap || desc;
  return `<figure class="dg dg-${kind}${extra ? ' dg-anim' : ''}"><div class="dg-scroll">` +
    `<svg viewBox="0 0 ${r1(W)} ${r1(H)}" width="${r1(W)}" style="--dgw:${r1(W)}px" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg">` +
    `<defs><marker id="dgA" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dg-ah"></path></marker>` +
    `<pattern id="dgX" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" class="dg-hatch"></line></pattern></defs>` +
    inner + `</svg></div>` + extra + (cap ? `<figcaption>${esc(cap)}</figcaption>` : '') + `</figure>`;
}
const animButtons = () => `<div class="dg-ctl"><button type="button" class="dg-btn" data-dg="play">Play</button><button type="button" class="dg-btn" data-dg="replay">Replay</button></div>`;

/* ---------- wave: "Name: 0011.x==|1 ; label, label" ---------- */
function wave(lines) {
  const { o, body } = opts(lines);
  const sigs = [], marks = [];
  for (const l of body) {
    if (l.startsWith('^')) { const [t, rest] = quoted(l.slice(1)); marks.push({ at: parseFloat(rest), label: t }); continue; }
    const i = l.indexOf(':'); if (i < 0) continue;
    let name = l.slice(0, i).trim(), rest = l.slice(i + 1).trim(), accent = false;
    if (name.startsWith('!')) { accent = true; name = name.slice(1).trim(); }
    const semi = rest.indexOf(';');
    const w = (semi < 0 ? rest : rest.slice(0, semi)).replace(/\s+/g, '');
    const labels = semi < 0 ? [] : rest.slice(semi + 1).split(',').map(s => s.trim());
    sigs.push({ name, w, labels, accent });
  }
  const n = Math.max(1, ...sigs.map(s => s.w.length));
  const lw = Math.max(0, ...sigs.map(s => tw(s.name))) + (sigs.some(s => s.name) ? 18 : 4);
  const u = parseFloat(o.unit) || Math.max(14, Math.min(34, 600 / n));
  const rowH = 40, top = marks.some(m => m.label) ? 26 : 8;
  const ticks = o.ticks ? o.ticks.split(',').map(s => { const [t, rest] = quoted(s); return { at: parseFloat(rest), label: t }; }) : [];
  const W = lw + n * u + 12, H = top + sigs.length * rowH + (ticks.length ? 22 : 6);
  let g = '';
  sigs.forEach((s, k) => {
    const y0 = top + k * rowH, hi = y0 + 8, lo = y0 + 30, mid = y0 + 19;
    if (s.name) g += text(lw - 12, mid + 4, s.name, 'dg-tx', 'end');
    const cls = s.accent ? 'dg-ln dg-acc' : 'dg-ln';
    let prev = null, li = 0, d = '';
    const lvl = c => c === '1' ? hi : c === '0' ? lo : mid;
    // resolve '.' into runs
    const cells = []; for (const c of s.w) { if (c === '.' && cells.length) cells.push({ c: cells[cells.length - 1].c, cont: true }); else cells.push({ c, cont: false }); }
    let i = 0;
    while (i < cells.length) {
      const c = cells[i].c, x = lw + i * u;
      if (c === '|') { g += `<path d="M${r1(x + u / 2 - 4)} ${y0 + 4}l6 30M${r1(x + u / 2 + 1)} ${y0 + 4}l6 30" class="dg-mu"></path>`; i++; continue; }
      if (c === '=' || c === 'x') {
        let j = i + 1; while (j < cells.length && cells[j].cont && cells[j].c === c) j++;
        const x1 = x, x2 = lw + j * u, e = Math.min(5, (x2 - x1) / 3);
        const shape = `M${r1(x1)} ${mid}L${r1(x1 + e)} ${hi}H${r1(x2 - e)}L${r1(x2)} ${mid}L${r1(x2 - e)} ${lo}H${r1(x1 + e)}Z`;
        g += `<path d="${shape}" class="${c === 'x' ? 'dg-xfill' : 'dg-band'}"></path><path d="${shape}" class="${cls}" fill="none"></path>`;
        if (c === '=') { const t = s.labels[li++] || ''; if (t) g += text((x1 + x2) / 2, mid + 4.5, t, 'dg-tx dg-sm', 'middle'); }
        prev = null; i = j; continue;
      }
      if (c === '0' || c === '1' || c === 'z') {
        let j = i + 1; while (j < cells.length && cells[j].c === c) j++;
        const y = lvl(c), x2 = lw + j * u;
        if (prev !== null && prev !== y) d += `M${r1(x)} ${prev}V${y}`;
        if (prev === null && i > 0 && /[=x]/.test(cells[i - 1].c)) d += `M${r1(x)} ${mid}L${r1(x + 4)} ${y}`;
        d += `M${r1(x)} ${y}H${r1(x2)}`;
        prev = y; i = j; continue;
      }
      i++;
    }
    if (d) g += `<path d="${d}" class="${cls}" stroke-linejoin="round"></path>`;
  });
  for (const m of marks) {
    const x = lw + m.at * u;
    g += `<path d="M${r1(x)} ${top - 4}V${H - (ticks.length ? 20 : 4)}" class="dg-mark"></path>`;
    if (m.label) g += text(x, 14, m.label, 'dg-tx dg-sm dg-markt', 'middle');
  }
  for (const t of ticks) g += text(lw + t.at * u, H - 5, t.label, 'dg-txm dg-sm', 'middle');
  const anim = 'animate' in o;
  if (anim) {
    const secs = parseFloat(o.animate) || 4;
    g += `<g class="dg-cover" style="--dgs:${secs}s;--dgx:${r1(n * u + 8)}px"><rect x="${r1(lw - 2)}" y="0" width="${r1(n * u + 14)}" height="${H}" class="dg-bg"></rect><path d="M${r1(lw - 2)} 0V${H}" class="dg-cursor"></path></g>`;
  }
  const desc = 'Timing diagram: ' + sigs.map(s => s.name).filter(Boolean).join(', ');
  return figure('wave', W, H, g, o, desc, anim ? animButtons() : '');
}

/* ---------- timeline: "Row: 0-35 "text" a, 40-75 "text" b"  and  "^ 12 "label"" ---------- */
function timeline(lines) {
  const { o, body } = opts(lines);
  const [t0, t1] = (o.scale || '0 100').split(/\s+/).map(parseFloat);
  const rows = [], marks = [];
  for (const l of body) {
    if (l.startsWith('^')) { const [t, rest] = quoted(l.slice(1)); marks.push({ at: parseFloat(rest), label: t }); continue; }
    const i = l.indexOf(':'); if (i < 0) continue;
    const name = l.slice(0, i).trim(), segs = [];
    for (const part of l.slice(i + 1).split(',')) {
      if (!part.trim()) continue;
      const [t, rest] = quoted(part); const m = rest.match(/^([\d.]+)\s*-\s*([\d.]+)\s*(\w*)/);
      if (m) segs.push({ a: parseFloat(m[1]), b: parseFloat(m[2]), text: t, kind: m[3] || 'a' });
    }
    rows.push({ name, segs });
  }
  const lw = Math.max(...rows.map(r => tw(r.name))) + 20, PW = parseFloat(o.width) || 600, sx = PW / (t1 - t0);
  const rowH = 38, top = marks.length ? 24 : 6;
  const ticks = o.ticks ? o.ticks.split(',').map(s => s.trim()).filter(Boolean) : [];
  const W = lw + PW + 34, H = top + rows.length * rowH + 26;
  let g = '';
  rows.forEach((r, k) => {
    const y = top + k * rowH;
    g += text(lw - 12, y + rowH / 2 + 4, r.name, 'dg-tx', 'end');
    g += `<path d="M${lw} ${y + rowH / 2}H${lw + PW}" class="dg-base"></path>`;
    for (const s of r.segs) {
      const x1 = lw + (s.a - t0) * sx, x2 = lw + (s.b - t0) * sx;
      g += `<rect x="${r1(x1)}" y="${y + 6}" width="${r1(Math.max(3, x2 - x1))}" height="${rowH - 12}" rx="4" class="dg-seg dg-k-${esc(s.kind)}"></rect>`;
      if (s.text && tw(s.text, 12) < x2 - x1 - 6) g += text((x1 + x2) / 2, y + rowH / 2 + 4, s.text, 'dg-tx dg-sm', 'middle');
      else if (s.text) g += text(x2 + 4, y + rowH / 2 + 4, s.text, 'dg-txm dg-sm', 'start');
    }
  });
  for (const m of marks) {
    const x = lw + (m.at - t0) * sx;
    g += `<path d="M${r1(x)} ${top - 4}V${top + rows.length * rowH}" class="dg-mark"></path>` + text(x, 14, m.label, 'dg-tx dg-sm dg-markt', 'middle');
  }
  const unit = o.unit ? ' ' + o.unit : '';
  g += `<path d="M${lw} ${H - 22}H${lw + PW}" class="dg-mu"></path>`;
  for (const t of ticks) { const v = parseFloat(t), x = lw + (v - t0) * sx; g += `<path d="M${r1(x)} ${H - 25}v6" class="dg-mu"></path>` + text(x, H - 6, t + unit, 'dg-txm dg-sm', 'middle'); }
  return figure('timeline', W, H, g, o, 'Timeline: ' + rows.map(r => r.name).join(', '));
}

/* ---------- packet: "Label :: S | 0xD0 "caption" | ACK* | ... | P"  (* = sent by the other side) ---------- */
function packet(lines) {
  const { o, body } = opts(lines);
  const rows = body.map(l => {
    let label = '', rest = l;
    const i = l.indexOf('::'); if (i >= 0) { label = l.slice(0, i).trim(); rest = l.slice(i + 2); }
    const fields = rest.split('|').map(s => s.trim()).filter(Boolean).map(f => {
      let [cap, main] = quoted(f); let other = false;
      if (main.endsWith('*')) { other = true; main = main.slice(0, -1).trim(); }
      const kind = /^(S|Sr|P|start|stop)$/.test(main) ? 'cond' : /^(N?ACK)$/.test(main) ? 'ack' : /^idle$/.test(main) ? 'idle' : 'data';
      const w = Math.max(kind === 'cond' ? 34 : kind === 'ack' ? 46 : 52, tw(main, 13) + 20, cap ? tw(cap, 11) + 10 : 0);
      return { main, cap, other, kind, w };
    });
    return { label, fields };
  });
  const lw = rows.some(r => r.label) ? Math.max(...rows.map(r => tw(r.label))) + 18 : 0;
  const MAXW = parseFloat(o.width) || 680;
  const capH = rows.some(r => r.fields.some(f => f.cap)) ? 18 : 0;
  const lines2 = [];   // wrap long rows
  for (const r of rows) {
    let cur = { label: r.label, fields: [] }, x = 0;
    for (const f of r.fields) { if (x + f.w > MAXW - lw && cur.fields.length) { lines2.push(cur); cur = { label: '', fields: [] }; x = 0; } cur.fields.push(f); x += f.w + 4; }
    lines2.push(cur);
  }
  const rowH = 34 + capH + 12, legend = rows.some(r => r.fields.some(f => f.other));
  const W = Math.min(MAXW, lw + Math.max(...lines2.map(l => l.fields.reduce((a, f) => a + f.w + 4, 0)))) + 8;
  const H = lines2.length * rowH + (legend ? 24 : 0) + 4;
  let g = '';
  lines2.forEach((r, k) => {
    const y = 4 + k * rowH; let x = lw;
    if (r.label) g += text(lw - 12, y + 21, r.label, 'dg-tx', 'end');
    for (const f of r.fields) {
      const cls = f.kind === 'cond' ? 'dg-pk-cond' : f.kind === 'idle' ? 'dg-pk-idle' : f.other ? 'dg-pk-b' : 'dg-pk-a';
      g += `<rect x="${r1(x)}" y="${y}" width="${r1(f.w)}" height="30" rx="${f.kind === 'cond' ? 15 : 5}" class="dg-pk ${cls}"></rect>`;
      g += text(x + f.w / 2, y + 19.5, f.main, f.kind === 'data' ? 'dg-tx dg-mono' : 'dg-tx dg-b', 'middle');
      if (f.cap) g += text(x + f.w / 2, y + 30 + 14, f.cap, 'dg-txm dg-xs', 'middle');
      x += f.w + 4;
    }
  });
  if (legend) {
    const y = H - 18, [a, b] = (o.legend || 'controller sends | device sends').split('|').map(s => s.trim());
    g += `<rect x="${lw}" y="${y}" width="14" height="14" rx="3" class="dg-pk dg-pk-a"></rect>` + text(lw + 20, y + 11, a, 'dg-txm dg-sm') +
      `<rect x="${r1(lw + 40 + tw(a, 12))}" y="${y}" width="14" height="14" rx="3" class="dg-pk dg-pk-b"></rect>` + text(lw + 60 + tw(a, 12), y + 11, b, 'dg-txm dg-sm');
  }
  return figure('packet', W, H, g, o, 'Transfer: ' + rows.map(r => r.fields.map(f => f.main).join(' ')).join('; '));
}

/* ---------- flow: "a[Text] -> b(Text) -> c{Question?} : edge label", "@dir down" ---------- */
function flow(lines) {
  const { o, body } = opts(lines);
  const nodes = new Map(), edges = [], order = [];
  const node = tok => {
    const m = tok.trim().match(/^([\w.-]+)\s*(?:\[(.*)\]|\((.*)\)|\{(.*)\})?$/);
    if (!m) return null;
    const id = m[1];
    if (!nodes.has(id)) { nodes.set(id, { id, text: id, shape: 'box' }); order.push(id); }
    const n = nodes.get(id);
    if (m[2] !== undefined) { n.text = m[2]; n.shape = 'box'; } else if (m[3] !== undefined) { n.text = m[3]; n.shape = 'round'; } else if (m[4] !== undefined) { n.text = m[4]; n.shape = 'diamond'; }
    return id;
  };
  for (const l of body) {
    let line = l, label = '';
    const li = l.lastIndexOf(' : '); if (li >= 0) { label = l.slice(li + 3).trim(); line = l.slice(0, li); }
    const parts = line.split('->').map(node);
    for (let i = 0; i + 1 < parts.length; i++) if (parts[i] && parts[i + 1]) edges.push({ a: parts[i], b: parts[i + 1], label: i === parts.length - 2 ? label : '' });
  }
  const down = o.dir === 'down';
  for (const n of nodes.values()) {
    const ls = n.text.split('\\n');
    const tws = Math.max(...ls.map(s => tw(s)));
    n.w = n.shape === 'diamond' ? Math.max(100, tws * 1.45 + 34) : Math.max(70, tws + 24);
    n.h = n.shape === 'diamond' ? Math.max(48, ls.length * 17 * 1.55 + 18) : ls.length * 17 + 16;
  }
  // back edges by DFS in declaration order, then longest-path ranks
  const out = new Map(order.map(id => [id, []])); edges.forEach(e => out.get(e.a).push(e));
  const state = new Map();
  const dfs = id => { state.set(id, 1); for (const e of out.get(id)) { const s = state.get(e.b); if (s === 1) e.back = true; else if (!s) dfs(e.b); } state.set(id, 2); };
  for (const id of order) if (!state.get(id)) dfs(id);
  const rank = new Map(order.map(id => [id, 0]));
  for (let pass = 0; pass < order.length; pass++) for (const e of edges) if (!e.back && rank.get(e.b) < rank.get(e.a) + 1) rank.set(e.b, rank.get(e.a) + 1);
  const R = Math.max(...rank.values()) + 1, layers = Array.from({ length: R }, () => []);
  for (const id of order) layers[rank.get(id)].push(nodes.get(id));
  const GAPR = parseFloat(o.gap) || (down ? 34 : 46), GAPN = 18;
  // size of each layer along and across the flow
  const along = layers.map(L => Math.max(...L.map(n => down ? n.h : n.w)));
  // across the flow: each node wants to sit in line with its parents (so the main path is straight); overlaps push right/down
  const preds = new Map(order.map(id => [id, []])); edges.forEach(e => { if (!e.back) preds.get(e.b).push(e.a); });
  const size = n => down ? n.w : n.h;
  let pos = 0;
  layers.forEach((L, r) => {
    const want = L.map((n, k) => { const ps = preds.get(n.id).map(id => nodes.get(id)).filter(p => p.c !== undefined); return { n, k, c: ps.length ? ps.reduce((a, p) => a + p.c, 0) / ps.length : null }; });
    let next = -Infinity;
    const placed = want.slice().sort((a, b) => (a.c === null) - (b.c === null) || (a.c ?? 0) - (b.c ?? 0) || a.k - b.k);
    for (const w of placed) {
      let c = w.c === null ? Math.max(next + GAPN + size(w.n) / 2, size(w.n) / 2) : w.c;
      if (c - size(w.n) / 2 < next + GAPN) c = next + GAPN + size(w.n) / 2;
      w.n.c = c; next = c + size(w.n) / 2;
    }
    for (const n of L) { if (down) { n.x = n.c - n.w / 2; n.y = pos + (along[r] - n.h) / 2; } else { n.y = n.c - n.h / 2; n.x = pos + (along[r] - n.w) / 2; } }
    pos += along[r] + GAPR;
  });
  const minC = Math.min(...[...nodes.values()].map(n => down ? n.x : n.y));
  for (const n of nodes.values()) { if (down) n.x -= minC; else n.y -= minC; }
  const span = Math.max(...[...nodes.values()].map(n => down ? n.x + n.w : n.y + n.h));
  const backs = edges.filter(e => e.back);
  const pad = 8, extra = backs.length ? 30 + backs.length * 14 : 0;
  let W = (down ? span : pos - GAPR) + pad * 2 + (down ? extra : 0), H = (down ? pos - GAPR : span) + pad * 2 + (down ? 0 : extra);
  if (down) { if (backs.length) H += 14 + backs.length * 4; }
  let g = '', backRight = 0;
  const P = n => ({ x: n.x + pad, y: n.y + pad, cx: n.x + pad + n.w / 2, cy: n.y + pad + n.h / 2, r: n.x + pad + n.w, b: n.y + pad + n.h });
  let bi = 0, labelRight = 0, labelBottom = 0;
  const geo = [];
  for (const e of edges) {
    if (e.back) continue;
    const A = P(nodes.get(e.a)), B = P(nodes.get(e.b));
    let d, lx, ly;
    if (down) {
      const sx = A.cx, sy = A.b, ex = B.cx, ey = B.y - 2;
      d = Math.abs(sx - ex) < 1 ? `M${r1(sx)} ${r1(sy)}V${r1(ey)}` : `M${r1(sx)} ${r1(sy)}V${r1((sy + ey) / 2)}H${r1(ex)}V${r1(ey)}`;
      lx = ex + 6; ly = ey - 5;
      if (e.label) labelRight = Math.max(labelRight, lx + tw(e.label, 12));
    } else {
      const sx = A.r, sy = A.cy, ex = B.x - 2, ey = B.cy;
      d = Math.abs(sy - ey) < 1 ? `M${r1(sx)} ${r1(sy)}H${r1(ex)}` : `M${r1(sx)} ${r1(sy)}H${r1((sx + ex) / 2)}V${r1(ey)}H${r1(ex)}`;
      lx = (sx + ex) / 2; ly = Math.min(sy, ey) - 6;
      if (e.label) labelBottom = Math.max(labelBottom, ly + 6);
    }
    g += `<path d="${d}" class="dg-edge" marker-end="url(#dgA)"></path>`;
    if (e.label) g += `<rect x="${r1(lx - (down ? 0 : tw(e.label, 12) / 2) - 3)}" y="${r1(ly - 12)}" width="${r1(tw(e.label, 12) + 6)}" height="16" class="dg-bg"></rect>` + text(lx, ly, e.label, 'dg-txm dg-sm', down ? 'start' : 'middle');
  }
  const maxR = Math.max(labelRight, ...[...nodes.values()].map(n => n.x + n.w + pad)), maxB = Math.max(labelBottom, ...[...nodes.values()].map(n => n.y + n.h + pad));
  for (const e of edges) {
    if (!e.back) continue;
    const A = P(nodes.get(e.a)), B = P(nodes.get(e.b));
    let d, lx, ly;
    bi++;
    if (down) {
      const x = maxR + 16 + bi * 14;
      const fwd = out.get(e.a).some(f => !f.back);
      d = fwd ? `M${r1(A.r)} ${r1(A.cy)}H${r1(x)}V${r1(B.cy)}H${r1(B.r + 2)}` : `M${r1(A.cx)} ${r1(A.b)}V${r1(A.b + 10 + bi * 4)}H${r1(x)}V${r1(B.cy)}H${r1(B.r + 2)}`;
      lx = x + 6; ly = (A.cy + B.cy) / 2 + (bi - 1) * 16;
      backRight = Math.max(backRight, lx + tw(e.label || '', 12));
    } else {
      const y = maxB + 16 + bi * 14; d = `M${r1(A.cx)} ${r1(A.b)}V${r1(y)}H${r1(B.cx)}V${r1(B.b + 2)}`; lx = (A.cx + B.cx) / 2; ly = y + 14;
    }
    g += `<path d="${d}" class="dg-edge dg-back" marker-end="url(#dgA)"></path>`;
    if (e.label) g += text(lx, ly + 4, e.label, 'dg-txm dg-sm', down ? 'start' : 'middle');
  }
  for (const n of nodes.values()) {
    const p = P(n);
    if (n.shape === 'diamond') g += `<path d="M${r1(p.cx)} ${r1(p.y)}L${r1(p.r)} ${r1(p.cy)}L${r1(p.cx)} ${r1(p.b)}L${r1(p.x)} ${r1(p.cy)}Z" class="dg-node dg-dia"></path>`;
    else g += `<rect x="${r1(p.x)}" y="${r1(p.y)}" width="${r1(n.w)}" height="${r1(n.h)}" rx="${n.shape === 'round' ? r1(n.h / 2) : 7}" class="dg-node${n.shape === 'round' ? ' dg-term' : ''}"></rect>`;
    g += text(p.cx, p.cy + 4.5, n.text, 'dg-tx', 'middle');
  }
  if (down) W = Math.max(W, backRight + 8, labelRight + 8, backs.length ? maxR + 30 + backs.length * 14 : 0); else H = Math.max(H, backs.length ? maxB + 40 + backs.length * 14 : 0);
  return figure('flow', W, H, g, o, 'Diagram: ' + order.map(id => nodes.get(id).text.replace(/\\n/g, ' ')).join(', then '));
}

/* ---------- schematic: drawing commands on a 20 px grid ---------- */
function schematic(lines) {
  const { o, body } = opts(lines);
  const G = 20, P = v => r1(parseFloat(v) * G);
  let g = '', W = 0, H = 0;
  const grow = (x, y) => { W = Math.max(W, x); H = Math.max(H, y); };
  const desc = [];
  // a two-unit part along the x or y axis, starting at (x, y): leads, then the body drawn by fn(cx, cy, vertical)
  const two = (x, y, dir, fn, label) => {
    const v = dir !== 'h', X = P(x), Y = P(y), cx = v ? X : X + G, cy = v ? Y + G : Y;
    g += v ? `<path d="M${X} ${Y}V${cy - 10}M${X} ${cy + 10}V${Y + 2 * G}" class="dg-ln"></path>` : `<path d="M${X} ${Y}H${cx - 10}M${cx + 10} ${Y}H${X + 2 * G}" class="dg-ln"></path>`;
    g += fn(cx, cy, v);
    const off = fn.led ? 26 : 16;
    if (label) g += v ? text(cx + off, cy + 4, label, 'dg-tx dg-sm') : text(cx, cy - off - (fn.led ? 4 : 0), label, 'dg-tx dg-sm', 'middle');
    grow(v ? cx + off + tw(label || '', 12) : X + 2 * G, v ? Y + 2 * G : cy + 12);
  };
  const ledBody = (cx, cy, v) => (v ? `<path d="M${cx - 8} ${cy - 7}h16l-8 13z M${cx - 8} ${cy + 7}h16" class="dg-ln dg-ledf"></path><path d="M${cx + 11} ${cy - 2}l6 -5m-3 0h3v3M${cx + 11} ${cy + 4}l6 -5m-3 0h3v3" class="dg-ln dg-acc"></path>` : `<path d="M${cx - 7} ${cy - 8}v16l13 -8z M${cx + 7} ${cy - 8}v16" class="dg-ln dg-ledf"></path><path d="M${cx - 1} ${cy - 11}l5 -6m-3 0h3v3M${cx + 5} ${cy - 11}l5 -6m-3 0h3v3" class="dg-ln dg-acc"></path>`);
  ledBody.led = true;
  for (const l of body) {
    const [lab, rest] = quoted(l);
    const a = rest.split(/\s+/), c = a[0], n = a.slice(1).filter(s => /^-?[\d.]+$/.test(s)).map(Number), w = a.slice(1).filter(s => !/^-?[\d.]+$/.test(s));
    const [x, y] = n;
    if (lab) desc.push(lab.replace(/\\n/g, ' '));
    switch (c) {
      case 'size': W = Math.max(W, P(n[0])); H = Math.max(H, P(n[1])); break;
      case 'wire': { let d = ''; for (let i = 0; i + 1 < n.length; i += 2) { d += (i ? 'L' : 'M') + P(n[i]) + ' ' + P(n[i + 1]); grow(P(n[i]), P(n[i + 1])); } g += `<path d="${d}" class="dg-ln" stroke-linejoin="round"></path>`; break; }
      case 'dash': { let d = ''; for (let i = 0; i + 1 < n.length; i += 2) d += (i ? 'L' : 'M') + P(n[i]) + ' ' + P(n[i + 1]); g += `<path d="${d}" class="dg-mu dg-dash"></path>`; break; }
      case 'arrow': g += `<path d="M${P(x)} ${P(y)}L${P(n[2])} ${P(n[3])}" class="dg-edge" marker-end="url(#dgA)"></path>`; grow(P(n[2]), P(n[3])); break;
      case 'dot': g += `<circle cx="${P(x)}" cy="${P(y)}" r="3.2" class="dg-dot"></circle>`; break;
      case 'vcc': g += `<path d="M${P(x) - 12} ${P(y)}H${P(x) + 12}" class="dg-ln dg-thick"></path>` + text(P(x), P(y) - 8, lab || 'VCC', 'dg-tx dg-sm dg-b', 'middle'); grow(P(x) + 12 + tw(lab, 12) / 2, P(y)); break;
      case 'gnd': g += `<path d="M${P(x)} ${P(y)}v6M${P(x) - 12} ${P(y) + 6}h24M${P(x) - 7} ${P(y) + 11}h14M${P(x) - 3} ${P(y) + 16}h6" class="dg-ln"></path>`; grow(P(x) + 12, P(y) + 18); break;
      case 'res': two(x, y, w[0], (cx, cy, v) => v ? `<rect x="${cx - 6}" y="${cy - 10}" width="12" height="20" rx="2" class="dg-part"></rect>` : `<rect x="${cx - 10}" y="${cy - 6}" width="20" height="12" rx="2" class="dg-part"></rect>`, lab); break;
      case 'cap': two(x, y, w[0], (cx, cy, v) => v ? `<path d="M${cx - 10} ${cy - 4}h20M${cx - 10} ${cy + 4}h20M${cx} ${cy - 10}v6M${cx} ${cy + 4}v6" class="dg-ln dg-thick"></path>` : `<path d="M${cx - 4} ${cy - 10}v20M${cx + 4} ${cy - 10}v20M${cx - 10} ${cy}h6M${cx + 4} ${cy}h6" class="dg-ln dg-thick"></path>`, lab); break;
      case 'btn': two(x, y, w[0], (cx, cy, v) => v ? `<path d="M${cx} ${cy - 10}v2M${cx} ${cy + 10}v-2M${cx - 9} ${cy - 2}h18M${cx} ${cy - 2}v-7M${cx - 5} ${cy - 9}h10" class="dg-ln"></path><circle cx="${cx}" cy="${cy - 8}" r="0"></circle><circle cx="${cx}" cy="${cy + 8}" r="2" class="dg-dot"></circle>` : `<path d="M${cx - 10} ${cy}h2M${cx + 10} ${cy}h-2M${cx - 8} ${cy - 5}h16M${cx} ${cy - 5}v-6M${cx - 5} ${cy - 11}h10" class="dg-ln"></path><circle cx="${cx - 8}" cy="${cy}" r="2" class="dg-dot"></circle><circle cx="${cx + 8}" cy="${cy}" r="2" class="dg-dot"></circle>`, lab); break;
      case 'sw': two(x, y, w[0], (cx, cy, v) => v ? `<circle cx="${cx}" cy="${cy - 9}" r="2" class="dg-dot"></circle><circle cx="${cx}" cy="${cy + 9}" r="2" class="dg-dot"></circle><path d="M${cx} ${cy + 9}L${cx + 9} ${cy - 7}" class="dg-ln"></path>` : `<circle cx="${cx - 9}" cy="${cy}" r="2" class="dg-dot"></circle><circle cx="${cx + 9}" cy="${cy}" r="2" class="dg-dot"></circle><path d="M${cx - 9} ${cy}L${cx + 7} ${cy - 9}" class="dg-ln"></path>`, lab); break;
      case 'led': two(x, y, w[0], ledBody, lab); break;
      case 'diode': two(x, y, w[0], (cx, cy, v) => v ? `<path d="M${cx - 8} ${cy - 7}h16l-8 13z M${cx - 8} ${cy + 7}h16" class="dg-ln dg-ledf"></path>` : `<path d="M${cx - 7} ${cy - 8}v16l13 -8z M${cx + 7} ${cy - 8}v16" class="dg-ln dg-ledf"></path>`, lab); break;
      case 'motor': g += `<circle cx="${P(x)}" cy="${P(y)}" r="16" class="dg-part"></circle>` + text(P(x), P(y) + 5, lab || 'M', 'dg-tx dg-b', 'middle'); grow(P(x) + 18, P(y) + 18); break;
      case 'box': case 'chip': {
        const X = P(x), Y = P(y), BW = P(n[2]), BH = P(n[3]);
        g += `<rect x="${X}" y="${Y}" width="${BW}" height="${BH}" rx="${c === 'chip' ? 6 : 5}" class="${c === 'chip' ? 'dg-chip' : 'dg-node'}${w.includes('muted') ? ' dg-mutedbox' : ''}"></rect>`;
        if (lab) g += c === 'chip' ? text(X + 8, Y + 17, lab, 'dg-tx dg-b') : text(X + BW / 2, Y + BH / 2 + 4.5, lab, 'dg-tx', 'middle');
        grow(X + BW + 2, Y + BH + 2); break;
      }
      case 'label': {
        const anchor = w.includes('r') ? 'end' : w.includes('c') ? 'middle' : 'start';
        const cls = (w.includes('m') ? 'dg-txm' : 'dg-tx') + (w.includes('b') ? ' dg-b' : '') + (w.includes('s') ? ' dg-sm' : '') + (w.includes('mono') ? ' dg-mono' : '');
        g += text(P(x), P(y) + 4.5, lab, cls, anchor);
        grow(P(x) + (anchor === 'start' ? tw(lab) : anchor === 'middle' ? tw(lab) / 2 : 0), P(y) + 10); break;
      }
      case 'seg7': {
        const X = P(x), Y = P(y), s = 40, t = 8;
        const segs = { a: [X + t, Y, s, t, 'h'], b: [X + s + t, Y + t, t, s, 'v'], c: [X + s + t, Y + s + 2 * t, t, s, 'v'], d: [X + t, Y + 2 * s + 2 * t, s, t, 'h'], e: [X, Y + s + 2 * t, t, s, 'v'], f: [X, Y + t, t, s, 'v'], g: [X + t, Y + s + t, s, t, 'h'] };
        for (const [k, [sx, sy, sw, sh]] of Object.entries(segs)) {
          g += `<rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="3" class="dg-seg7"></rect>`;
          const lx = sw > sh ? sx + sw / 2 : sx + (sx === X ? -10 : sw + 10), ly = sw > sh ? sy + (k === 'a' ? -6 : k === 'd' ? sh + 14 : -5) : sy + sh / 2 + 4;
          g += text(lx, ly, k, 'dg-tx dg-sm dg-b', 'middle');
        }
        g += `<circle cx="${X + s + 2 * t + 10}" cy="${Y + 2 * s + 2 * t + 4}" r="4" class="dg-seg7"></circle>` + text(X + s + 2 * t + 22, Y + 2 * s + 2 * t + 8, 'dp', 'dg-tx dg-sm dg-b');
        grow(X + s + 2 * t + 40, Y + 2 * s + 3 * t + 14); break;
      }
    }
  }
  return figure('schematic', W + 8, H + 8, g, o, 'Circuit: ' + desc.join(', '));
}

/* ---------- levels: "3.3-2.3 | reads 1 (HIGH) | hi" (top band first) ---------- */
function levels(lines) {
  const { o, body } = opts(lines);
  const names = new Map();
  const bands = body.map(l => { const [r, t, k] = l.split('|').map(s => s.trim()); const [sa, sb] = r.split('-').map(s => s.trim()), a = parseFloat(sa), b = parseFloat(sb); names.set(a, sa); names.set(b, sb); return { hi: Math.max(a, b), lo: Math.min(a, b), text: t || '', kind: k || 'lo' }; });
  const vmax = Math.max(...bands.map(b => b.hi)), vmin = Math.min(...bands.map(b => b.lo)), HH = 220, top = 10, x0 = 64, bw = 60;
  const y = v => top + (vmax - v) / (vmax - vmin) * HH;
  let g = '';
  const ticks = new Set();
  for (const b of bands) {
    g += `<rect x="${x0}" y="${r1(y(b.hi))}" width="${bw}" height="${r1(y(b.lo) - y(b.hi))}" class="dg-lv dg-lv-${esc(b.kind)}"></rect>`;
    g += `<path d="M${x0 + bw + 6} ${r1((y(b.hi) + y(b.lo)) / 2)}h10" class="dg-mu"></path>` + text(x0 + bw + 22, (y(b.hi) + y(b.lo)) / 2 + 4.5, b.text, 'dg-tx');
    ticks.add(b.hi); ticks.add(b.lo);
  }
  for (const v of ticks) g += `<path d="M${x0 - 6} ${r1(y(v))}h${bw + 6}" class="dg-ln"></path>` + text(x0 - 10, y(v) + 4.5, names.get(v) + ' V', 'dg-tx dg-mono dg-sm', 'end');
  const W = x0 + bw + 30 + Math.max(...bands.map(b => tw(b.text))), H = HH + top * 2;
  return figure('levels', W, H, g, o, 'Voltage levels: ' + bands.map(b => `${b.lo} to ${b.hi} V ${b.text}`).join('; '));
}

/* ---------- formula: "lhs = numerator / denominator" (the first " / " with spaces is the fraction bar) ---------- */
function formula(lines) {
  const { o, body } = opts(lines);
  const rows = body.map(l => {
    const eq = l.indexOf(' = '), lhs = eq >= 0 ? l.slice(0, eq) : '', rhs = eq >= 0 ? l.slice(eq + 3) : l;
    const sl = rhs.indexOf(' / ');
    const right = sl < 0 ? `<span class="dg-f-in">${esc(rhs)}</span>` : `<span class="dg-frac"><span class="dg-num">${esc(rhs.slice(0, sl))}</span><span class="dg-den">${esc(rhs.slice(sl + 3))}</span></span>`;
    return `<div class="dg-f-row">${lhs ? `<span class="dg-f-in">${esc(lhs)} =</span>` : ''}${right}</div>`;
  });
  const cap = o.caption || '';
  return `<figure class="dg dg-formula" role="math" aria-label="${esc(cap || body.join('; '))}"><div class="dg-scroll"><div class="dg-f">${rows.join('')}</div></div>${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`;
}

const RENDER = { wave, timeline, packet, flow, schematic, levels, formula };
function render(kind, lines) {
  if (!RENDER[kind]) return null;
  try { return RENDER[kind](lines); } catch (e) { return `<pre class="md-code"><code>${esc('diagram error: ' + e.message + '\n' + lines.join('\n'))}</code></pre>`; }
}
module.exports = { render, KINDS };
