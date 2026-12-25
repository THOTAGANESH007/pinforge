// The Reference pages (tools/reference-site.js, content/reference/*.md, 25 Dec 2026): every part of the simulator and every board has an
// article with at least one document link and the four sections, every pin of the part is explained in its Pins table, and the pages build.
// Run: node tests/t_reference.js
const fs = require('fs'), path = require('path'), { load } = require('./harness');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'content/reference');
let P = 0, F = 0; const ck = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '   ' + String(JSON.stringify(x)).slice(0, 600))); if (c) P++; else F++; };
(async () => {
  const T = await load();
  const pins = JSON.parse(T.ev(`JSON.stringify(Object.fromEntries(Object.keys(D).map(t=>{let p=D[t].pins;try{if(typeof p=='function')p=p({attrs:{},type:t})}catch(e){p=null}return[t,p&&typeof p=='object'?Object.keys(p):[]]})))`));
  const types = Object.keys(pins);
  const art = t => { const f = path.join(DIR, t + '.md'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
  const missing = types.filter(t => !art(t));
  ck(`every part of the simulator (${types.length}) has an article in content/reference`, missing.length === 0, missing);
  ck('the three boards have an article', ['bluepill', 'lpc1768', 'nucleo'].every(b => art('board-' + b)));
  const noDoc = [], noSec = [], badUrl = [];
  for (const t of types.concat(['board-bluepill', 'board-lpc1768', 'board-nucleo'])) {
    const a = art(t); if (!a) continue;
    const docs = [...a.matchAll(/^doc: ([^|]+)\|([^|]+)\|\s*(\S+)\s*$/gm)];
    if (!docs.length && !['la', 'psu5', 'dcsup', 'irremote'].includes(t)) noDoc.push(t);   // tools of the simulator and the remote have none
    for (const d of docs) if (!/^https?:\/\/[^\s]+$/.test(d[3])) badUrl.push(t + ': ' + d[3]);
    if (!t.startsWith('board-') && (!/^## How it works/m.test(a) || !/^## Using it in PinForge/m.test(a))) noSec.push(t);
  }
  ck('every article (except the simulator\'s own sources and tools) has at least one document', noDoc.length === 0, noDoc);
  ck('every document line has a web address', badUrl.length === 0, badUrl);
  ck('every part article has "How it works" and "Using it in PinForge"', noSec.length === 0, noSec);
  // every pin of a part is explained in its Pins table (a row may name several pins: "A to G", "IN1 to IN4", "PWMn, Vn, Gn", "SDn, SCn")
  const unexplained = [];
  for (const t of types) {
    const a = art(t); if (!a || !pins[t].length) continue;
    const sec = (a.split(/^## Pins/m)[1] || '').split(/^## /m)[0];
    const names = [...sec.matchAll(/^\| ([^|]+) \|/gm)].map(m => m[1].trim()).filter(x => x !== 'Pin' && x !== '---');
    const covers = p => names.some(cell => cell.split(/,\s*/).some(n => {
      n = n.trim(); if (n === p) return true;
      let m = n.match(/^([A-Za-z_]*?)(\d+) to \1?(\d+)$/); if (m) { const q = p.match(/^([A-Za-z_]*?)(\d+)$/); return !!q && q[1] === m[1] && +q[2] >= +m[2] && +q[2] <= +m[3]; }
      m = n.match(/^([A-Z]) to ([A-Z])$/); if (m) return p.length === 1 && p >= m[1] && p <= m[2];
      if (/n$/.test(n) && n.length > 1) return new RegExp('^' + n.slice(0, -1).replace(/[+]/g, '\\+') + '\\d+$').test(p);
      m = n.match(/^(.*)x$/); if (m && n.length > 2) return new RegExp('^' + m[1] + '\\d+$').test(p);
      return false; }));
    for (const p of pins[t]) { const base = p.replace(/\.\d+$/, ''); if (!covers(p) && !covers(base)) unexplained.push(t + ':' + p); }
  }
  ck('every pin of every part is explained in its Pins table', unexplained.length === 0, unexplained);
  // the built pages
  const PUB = path.join(ROOT, 'public');
  const built = types.filter(t => fs.existsSync(path.join(PUB, 'reference/parts', t, 'index.html')));
  ck('a page is built for every part', built.length === types.length, types.filter(t => !built.includes(t)));
  const hc = fs.readFileSync(path.join(PUB, 'reference/parts/hcsr04/index.html'), 'utf8');
  ck('a part page has its datasheet link at the top and in Documents, its pins, and the examples that use it', (hc.match(/HCSR04\.pdf/g) || []).length >= 2 && /<h2[^>]*>Pins<\/h2>/.test(hc) && /id="examples"/.test(hc) && /\/simulator\/\?example=/.test(hc));
  const idx = fs.readFileSync(path.join(PUB, 'reference/index.html'), 'utf8');
  ck('the index lists every part and the three boards', types.every(t => idx.includes('/reference/parts/' + t + '/')) && ['bluepill', 'lpc1768', 'nucleo'].every(b => idx.includes('/reference/boards/' + b + '/')));
  ck('no page links to "#" (the old reference page had 24 dead links)', !/href="#"/.test(idx) && !/href="#"/.test(hc));
  console.log(`== t_reference ${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
