// The Reference pages of the website (25 Dec 2026): /reference/ (every board and part, searchable), /reference/boards/<id>/ and
// /reference/parts/<type>/. Each page is an article from content/reference/<id>.md: what the part is, how it works, its pins and how to
// use it in PinForge, then its documents (datasheets, manuals, guides) and the examples that use it.
// An article starts with a front matter block:
//   ---
//   title: HC-SR04 ultrasonic distance sensor
//   doc: Datasheet | HC-SR04 ultrasonic ranging module | https://...      (one line a document: kind | title | address)
//   ---
// The list of parts and their categories comes from the simulator's own catalogue (src/ui/parts-catalog.js), so a new part shows here
// at once; a part with no article yet says so on its page (tests/t_reference.js lists them).
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'content', 'reference');
const MD = require(path.join(ROOT, 'admin', 'md.js'));
// the lesson renderer gives "##" as <h3> (a lesson's sections are the <h2>s); an article here starts its sections at "##"
const slug = t => t.replace(/<[^>]+>/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const render = md => MD.render(md).replace(/<h4>([\s\S]*?)<\/h4>/g, '<h5x>$1</h5x>').replace(/<h3>([\s\S]*?)<\/h3>/g, (m, t) => `<h2 id="${slug(t)}">${t}</h2>`).replace(/<(\/?)h5x>/g, '<$1h3>');

function catalog() {
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/ui/parts-catalog.js'), 'utf8') + '\n;this.__C=PK_CATS;this.__R=PK_ROWS;this.__G=PK_GROUP;', ctx);
  const rows = ctx.__R.trim().split('\n').map(l => l.split('|')).filter(r => r[2]).map(r => ({ cat: r[0], sub: r[1], type: r[2], name: r[3], what: r[4], by: r[5], supply: r[6], how: r[7] || '' }));
  return { cats: ctx.__C.map(c => ({ id: c.id, label: c.label })), rows, group: ctx.__G };
}
function parse(file) {
  const src = fs.readFileSync(file, 'utf8'), m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  const meta = { docs: [] }; let body = src;
  if (m) {
    body = src.slice(m[0].length);
    for (const line of m[1].split('\n')) {
      const k = line.match(/^(\w+):\s*(.*)$/); if (!k) continue;
      if (k[1] === 'doc') { const [kind, title, url] = k[2].split('|').map(s => s.trim()); if (url) meta.docs.push({ kind, title, url }); }
      else meta[k[1]] = k[2].trim();
    }
  }
  return { meta, body: body.trim() };
}
function articles() {
  const out = {};
  if (!fs.existsSync(DIR)) return out;
  for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.md'))) out[f.slice(0, -3)] = parse(path.join(DIR, f));
  return out;
}
const BOARDS = [
  { id: 'bluepill', name: 'STM32 Blue Pill', chip: 'STM32F103C8 · Cortex-M3' },
  { id: 'lpc1768', name: 'NXP LPC1768', chip: 'LPC1768 · Cortex-M3' },
  { id: 'nucleo', name: 'NUCLEO-F411RE', chip: 'STM32F411RE · Cortex-M4F' },
];

module.exports = function referencePages({ page, siteHeader, esc, FOOTER, partNames, examplesIndex }) {
  const { cats, rows, group } = catalog(), A = articles(), names = partNames();
  // every part the simulator has, in the catalogue's order; a part missing from the catalogue goes to its group's category
  const typesInCat = new Set(rows.map(r => r.type));
  const parts = rows.map(r => Object.assign({}, r, { name: names[r.type] || r.name }));
  for (const [t, n] of Object.entries(names)) if (!typesInCat.has(t) && A[t]) parts.push({ cat: 'chips', sub: '', type: t, name: n, what: '', by: '', supply: '', how: '' });
  const byType = Object.fromEntries(parts.map(p => [p.type, p]));
  const usedBy = {};   // the examples that use each part
  for (const e of examplesIndex()) for (const q of ((e.circuit || {}).parts || [])) { (usedBy[q.type] = usedBy[q.type] || []); if (!usedBy[q.type].some(x => x.id === e.id)) usedBy[q.type].push({ id: e.id, title: e.title, board: e.board }); }
  const BN = { bluepill: 'Blue Pill', lpc1768: 'LPC1768', nucleo: 'NUCLEO-F411RE' };
  const catLabel = id => (cats.find(c => c.id === id) || {}).label || id;
  const ext = '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 3h4v4M13 3L7 9M11 9v4H3V5h4"/></svg>';

  // the side list: boards, then the parts by category (the open one is the page's own)
  function side(cur, curCat) {
    return `<nav class="rf-side" aria-label="Reference"><label class="rf-search"><span class="pf-sr">Search the reference</span><input type="search" placeholder="Search parts and boards" data-rfq></label>`
      + `<details open><summary>Boards</summary>${BOARDS.map(b => `<a href="/reference/boards/${b.id}/"${cur === b.id ? ' aria-current="page"' : ''} data-rfi="${esc((b.name + ' ' + b.chip).toLowerCase())}">${esc(b.name)}</a>`).join('')}</details>`
      + cats.filter(c => parts.some(p => p.cat === c.id)).map(c => `<details${c.id === curCat ? ' open' : ''}><summary>${esc(c.label)}</summary>${parts.filter(p => p.cat === c.id).map(p => `<a href="/reference/parts/${p.type}/"${cur === p.type ? ' aria-current="page"' : ''} data-rfi="${esc((p.name + ' ' + p.what + ' ' + p.by).toLowerCase())}">${esc(p.name)}</a>`).join('')}</details>`).join('')
      + `<p class="rf-none" data-rfnone hidden>Nothing matches.</p></nav>`;
  }
  function docsBox(docs) {
    if (!docs.length) return '';
    return `<div class="rf-docs">${docs.map(d => `<a class="rf-doc" href="${esc(MD.safeUrl(d.url) || '#')}" target="_blank" rel="noopener"><small>${esc(d.kind)}</small><span>${esc(d.title)}</span>${ext}</a>`).join('')}</div>`;
  }
  function docsSection(docs) {
    if (!docs.length) return '<h2 id="documents">Documents</h2><p>The documents for this page are being collected.</p>';
    return `<h2 id="documents">Documents</h2><ul>${docs.map(d => `<li><b>${esc(d.kind)}:</b> <a href="${esc(MD.safeUrl(d.url) || '#')}" target="_blank" rel="noopener">${esc(d.title)}</a></li>`).join('')}</ul>`;
  }
  function examplesSection(type) {
    const l = (usedBy[type] || []).slice(0, 10); if (!l.length) return '';
    return `<h2 id="examples">Examples that use it</h2><p>Open one in the simulator, press Run, then change it.</p><ul>${l.map(e => `<li><a href="/simulator/?example=${encodeURIComponent(e.id)}">${esc(e.title)}</a> <span class="rf-b">${esc(BN[e.board] || e.board)}</span></li>`).join('')}</ul>`;
  }
  function shell(cur, curCat, crumbs, inner, title, desc) {
    const body = `<div class="pf-page rf-page">${siteHeader('reference', 'site')}<div class="rf-wrap"><main class="rf-main">${crumbs ? `<nav class="rf-crumbs" aria-label="Breadcrumb">${crumbs}</nav>` : ''}${inner}</main>${side(cur, curCat)}</div>${FOOTER}</div>`
      + '<script src="/assets/reference.js" defer></script>';
    return { title, css: ['reference', 'refdocs'], bg: 'var(--vffffff)', body, data: null, desc };
  }
  const write = (rel, o) => page(rel, o);

  // ---------- one page a part
  for (const p of parts) {
    const a = A[p.type], meta = a ? a.meta : { docs: [] };
    const facts = [['Connects by', p.by || (p.how ? p.how : '')], ['Supply', p.supply], ['Category', catLabel(p.cat) + (p.sub ? ' · ' + p.sub : '')]].filter(x => x[1]);
    const inner = `<article class="rf-art"><h1>${esc(meta.title || p.name)}</h1>`
      + (p.what ? `<p class="rf-lead">${esc(p.what)}.</p>` : '')
      + `<dl class="rf-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`
      + docsBox(meta.docs)
      + (a ? render(a.body) : '<p>The article for this part is being written. Its documents and the examples that use it are below.</p>')
      + docsSection(meta.docs) + examplesSection(p.type)
      + `<p class="rf-try"><a class="btn" href="/simulator/new/">Try it in the simulator</a></p></article>`;
    write('reference/parts/' + p.type + '/index.html', shell(p.type, p.cat, `<a href="/reference/">Reference</a> › <a href="/reference/#${p.cat}">${esc(catLabel(p.cat))}</a> › <span>${esc(p.name)}</span>`, inner,
      (meta.title || p.name) + ' · datasheet and guide · PinForge', p.what ? p.name + ': ' + p.what + '. Datasheet, pins and how to use it.' : ''));
  }
  // ---------- one page a board
  for (const b of BOARDS) {
    const a = A['board-' + b.id], meta = a ? a.meta : { docs: [] };
    const inner = `<article class="rf-art"><h1>${esc(meta.title || b.name)}</h1><p class="rf-lead">${esc(b.chip)}</p>` + docsBox(meta.docs)
      + (a ? render(a.body) : '<p>The article for this board is being written.</p>') + docsSection(meta.docs)
      + `<p class="rf-try"><a class="btn" href="/simulator/new/">Start a project on it</a></p></article>`;
    write('reference/boards/' + b.id + '/index.html', shell(b.id, '', `<a href="/reference/">Reference</a> › <a href="/reference/#boards">Boards</a> › <span>${esc(b.name)}</span>`, inner, (meta.title || b.name) + ' · datasheet and manuals · PinForge', b.name + ' (' + b.chip + '): datasheet, reference manual and how PinForge simulates it.'));
  }
  // ---------- the index
  const withDocs = parts.filter(p => A[p.type] && A[p.type].meta.docs.length).length;
  const card = (href, name, line, tag, q) => `<a class="rf-card" href="${href}" data-rfi="${esc(q)}"><b>${esc(name)}</b>${line ? `<span>${esc(line)}</span>` : ''}${tag ? `<small>${esc(tag)}</small>` : ''}</a>`;
  const inner = `<article class="rf-art rf-index"><h1>Reference</h1><p class="rf-lead">Every board and part in PinForge, with its datasheet, its manuals and an article on how it works and how to wire it. ${parts.length} parts and ${BOARDS.length} boards.</p>`
    + `<h2 id="boards">Boards</h2><div class="rf-grid">${BOARDS.map(b => card('/reference/boards/' + b.id + '/', b.name, b.chip, '', (b.name + ' ' + b.chip).toLowerCase())).join('')}</div>`
    + cats.filter(c => parts.some(p => p.cat === c.id)).map(c => `<h2 id="${c.id}">${esc(c.label)}</h2><div class="rf-grid">${parts.filter(p => p.cat === c.id).map(p => card('/reference/parts/' + p.type + '/', p.name, p.what, p.by, (p.name + ' ' + p.what + ' ' + p.by).toLowerCase())).join('')}</div>`).join('')
    + `<p class="rf-none" data-rfnone hidden>Nothing matches.</p></article>`;
  write('reference/index.html', shell('', '', '', inner, 'Reference: datasheets and guides for every part · PinForge', 'Datasheets, manuals and how-it-works articles for every board and part in the PinForge simulator.'));
  return { parts: parts.map(p => p.type), withDocs, articles: Object.keys(A) };
};
