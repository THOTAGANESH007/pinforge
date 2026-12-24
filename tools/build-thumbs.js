'use strict';
/* Pictures of every example's circuit for the Community page (site/img/example-<id>.webp), drawn by the simulator itself, like the project
   cards' pictures: each example is loaded, run for a moment (so LEDs, displays and motors show something), and its circuit canvas (board,
   parts, wires; without the part-name labels) is saved as a WebP with a transparent background.
   Needs Chrome and playwright-core:  NODE_PATH=/path/to/node_modules node tools/build-thumbs.js [id ...]
   Then  node tools/build-site.js  copies them to public/assets/img and the cards use them. Re-run after changing an example's circuit. */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'site/img'), PAGE = 'file://' + path.join(ROOT, 'public/simulator/index.html');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome', H = 360, MAXW = 640, RUN_S = 2.5;   // picture height, widest picture (px), simulated seconds before the picture
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  await p.goto(PAGE); await p.waitForTimeout(800);
  const all = await p.evaluate(() => EXS.map(e => e.id).filter(id => id !== 'blank'));
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : all;
  let n = 0;
  for (const id of ids) {
    if (!all.includes(id)) { console.log('no example ' + id); continue; }
    // load and run it for a moment, then take the canvas as a standalone SVG fitted to its contents
    const svg = await p.evaluate(([id, secs]) => {
      if (run) stopSim(); loadExample(EXS.findIndex(e => e.id === id)); doRun(); clearInterval(fwTimer);
      for (let i = 0; i < 40000 && simT < secs && M && !M.halted; i++) fwTick();
      draw();
      const cv = document.getElementById('cv'); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const g of cv.children) { if (!g.getBBox) continue; const r = g.getBBox(); if (!r.width && !r.height) continue; x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.width); y1 = Math.max(y1, r.y + r.height); }
      const pad = 10, vb = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad].map(v => Math.round(v));
      const c = cv.cloneNode(true); c.querySelectorAll('.plbl,#cvl,#cvt').forEach(e => e.remove()); c.classList.remove('pn-on');   // part ids and pin-name tags are for the live page only
      // a display drawn on a live <canvas> (TFT) becomes a plain picture of what it shows now
      const live = [...cv.querySelectorAll('foreignObject')], copy = [...c.querySelectorAll('foreignObject')];
      live.forEach((fo, k) => { const cnv = fo.querySelector('canvas'), im = document.createElementNS('http://www.w3.org/2000/svg', 'image');
        ['x', 'y', 'width', 'height'].forEach(a => im.setAttribute(a, fo.getAttribute(a)));
        im.setAttribute('preserveAspectRatio', 'none'); im.setAttribute('href', cnv ? cnv.toDataURL('image/png') : '');
        copy[k].replaceWith(im); });
      stopSim();
      return { vb, body: c.innerHTML };
    }, [id, RUN_S]);
    const w = Math.min(MAXW, Math.round(H * svg.vb[2] / svg.vb[3])), h = Math.round(w * svg.vb[3] / svg.vb[2]);
    const doc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${svg.vb.join(' ')}" width="${w}" height="${h}">${svg.body}</svg>`;
    // draw it on a canvas and encode WebP in the browser (keeps the transparency)
    const q = await b.newPage();
    const data = await q.evaluate(async ([doc, w, h]) => {
      const img = new Image(), url = URL.createObjectURL(new Blob([doc], { type: 'image/svg+xml' }));
      await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('svg did not load')); img.src = url; });
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
      return c.toDataURL('image/webp', 0.86);
    }, [doc, w, h]);
    await q.close();
    const f = path.join(OUT, 'example-' + id + '.webp');
    fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64'));
    n++; console.log('wrote ' + path.relative(ROOT, f) + ' ' + w + 'x' + h + ' ' + fs.statSync(f).size + ' B');
  }
  await b.close(); console.log(n + ' pictures');
})().catch(e => { console.error(e); process.exit(1); });
