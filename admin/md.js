'use strict';
/* A small, safe Markdown renderer for lesson articles: headings, paragraphs, lists, tables, block quotes, code blocks (C is coloured),
   register bit pictures (```bits), drawn diagrams (```wave, timeline, packet, flow, schematic, levels, formula: see diagrams.js), images and links. Raw HTML is never passed through: every character of the text is escaped. No dependencies. */
const DG = require('./diagrams.js');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// links and images may only point to the web (http/https), to this site (/...) or to a place on the page (#...)
const safeUrl = u => { u = String(u).trim(); return /^(https?:\/\/|\/(?!\/)|#)/i.test(u) && !/[\s"'<>`]/.test(u) ? u : null; };

const KW = new Set('auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while bool true false uint8_t uint16_t uint32_t uint64_t int8_t int16_t int32_t int64_t size_t'.split(' '));
const TOK = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(^[ \t]*#[ \t]*\w+)|(\b0[xX][0-9a-fA-F]+[uUlL]*\b|\b\d+(?:\.\d+)?[uUlLfF]*\b)|([A-Za-z_]\w*)(?=\s*\()|([A-Za-z_]\w*)/gm;
function highlightC(src) {
  let out = '', last = 0;
  src.replace(TOK, (m, cm, str, pp, num, fn, word, off) => {
    out += esc(src.slice(last, off)); last = off + m.length;
    const cls = cm ? 'c-cm' : str ? 'c-st' : pp ? 'c-pp' : num ? 'c-nu' : fn ? (KW.has(fn) ? 'c-kw' : 'c-fn') : KW.has(word) ? 'c-kw' : '';
    out += cls ? `<span class="${cls}">${esc(m)}</span>` : esc(m);
    return m;
  });
  return out + esc(src.slice(last));
}

function inline(s) {
  // code spans first, so nothing inside them is formatted
  const parts = String(s).split(/(`[^`]+`)/g);
  return parts.map(p => {
    if (/^`[^`]+`$/.test(p)) return `<code>${esc(p.slice(1, -1))}</code>`;
    let t = esc(p);
    t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, u) => { const v = safeUrl(u.replace(/&amp;/g, '&')); return v ? `<img src="${esc(v)}" alt="${alt}" loading="lazy">` : m; });
    t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, u) => {
      const v = safeUrl(u.replace(/&amp;/g, '&')); if (!v) return txt;
      const ext = /^https?:/i.test(v);
      return `<a href="${esc(v)}"${ext ? ' rel="noopener" target="_blank"' : ''}${/^open in simulator/i.test(txt) ? ' class="btn md-sim"' : ''}>${txt}</a>`;
    });
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\w)/g, '$1<em>$2</em>');
    return t;
  }).join('');
}

// ```bits block: first line the register name (and optional width, default 32); then one field per line:  "18 = 1  P1.18 is an output"  or  "15:8 CLKDIV = 1  ..."
function bitsBlock(lines) {
  const head = (lines.shift() || 'Register').trim().split(/\s+/), name = head[0], width = Math.min(32, Math.max(8, +head[1] || 32));
  const fields = [];
  for (const l of lines) {
    const m = l.match(/^\s*(\d+)(?::(\d+))?\s*([A-Za-z_][\w]*)?\s*(?:=\s*([0-9A-Fa-fxXb]+))?\s*(.*)$/);
    if (!m) continue;
    const hi = +m[1], lo = m[2] !== undefined ? +m[2] : hi;
    if (hi >= width || lo > hi) continue;
    fields.push({ hi, lo, name: m[3] || '', val: m[4] || '', note: m[5] || '' });
  }
  let cells = '';
  for (let b = width - 1; b >= 0; b--) {
    const f = fields.find(x => b <= x.hi && b >= x.lo);
    cells += `<span class="bit${f ? ' on' : ''}" title="bit ${b}${f && f.name ? ' · ' + esc(f.name) : ''}"><i>${b}</i></span>`;
  }
  const rows = fields.map(f => `<tr><td class="mono">${f.hi === f.lo ? f.hi : f.hi + ':' + f.lo}</td><td class="mono">${esc(f.name || '–')}</td><td class="mono">${esc(f.val || '–')}</td><td>${inline(f.note)}</td></tr>`).join('');
  return `<figure class="md-bits"><figcaption class="mono">${esc(name)}</figcaption><div class="bitstrip" role="img" aria-label="${esc(name)}: bits ${fields.map(f => f.hi === f.lo ? f.hi : f.hi + ' to ' + f.lo).join(', ')} are used">${cells}</div>` +
    (rows ? `<table><thead><tr><th>Bits</th><th>Field</th><th>Value</th><th>Meaning</th></tr></thead><tbody>${rows}</tbody></table>` : '') + `</figure>`;
}

const isRow = l => /^\s*\|.*\|\s*$/.test(l);
const splitRow = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
const isSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);

function render(md) {
  const L = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  let html = '', i = 0, para = [];
  const flush = () => { if (para.length) { html += `<p>${inline(para.join(' '))}</p>\n`; para = []; } };
  while (i < L.length) {
    const l = L[i];
    let m;
    if (!l.trim()) { flush(); i++; continue; }
    if ((m = l.match(/^\s*```\s*([\w+-]*)\s*$/))) {          // code block
      flush(); const lang = m[1].toLowerCase(), body = []; i++;
      while (i < L.length && !/^\s*```\s*$/.test(L[i])) body.push(L[i++]);
      i++;
      if (lang === 'bits') { html += bitsBlock(body) + '\n'; continue; }
      if (DG.KINDS.includes(lang)) { html += DG.render(lang, body) + '\n'; continue; }
      const src = body.join('\n');
      html += `<pre class="md-code"><code>${lang === '' || lang === 'c' || lang === 'h' ? highlightC(src) : esc(src)}</code></pre>\n`;
      continue;
    }
    if ((m = l.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/))) { flush(); const n = Math.min(4, m[1].length + 1); html += `<h${n}>${inline(m[2])}</h${n}>\n`; i++; continue; }
    if (isRow(l)) {                                           // table (the line under the header row is optional)
      flush(); const rows = []; while (i < L.length && isRow(L[i])) rows.push(L[i++]);
      const head = splitRow(rows[0]), body = rows.slice(isSep(rows[1] || '') ? 2 : 1).filter(r => !isSep(r)).map(splitRow);
      html += `<div class="md-table"><table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>` +
        body.map(r => `<tr>${head.map((_, k) => `<td>${inline(r[k] || '')}</td>`).join('')}</tr>`).join('') + `</tbody></table></div>\n`;
      continue;
    }
    if (/^\s*>/.test(l)) {                                    // block quote: an "In simple words" box or a note
      flush(); const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*>\s?/, ''));
      html += `<blockquote class="md-note">${render(q.join('\n'))}</blockquote>\n`; continue;
    }
    if (/^\s*([-*]|\d+[.)])\s+/.test(l)) {                    // list
      flush(); const ordered = /^\s*\d+[.)]\s+/.test(l), items = [];
      while (i < L.length && (/^\s*([-*]|\d+[.)])\s+/.test(L[i]) || (/^\s{2,}\S/.test(L[i]) && items.length))) {
        if (/^\s*([-*]|\d+[.)])\s+/.test(L[i]) && !/^\s{4,}/.test(L[i])) items.push(L[i].replace(/^\s*([-*]|\d+[.)])\s+/, ''));
        else items[items.length - 1] += ' ' + L[i].trim();
        i++;
      }
      html += `<${ordered ? 'ol' : 'ul'}>${items.map(t => `<li>${inline(t)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>\n`; continue;
    }
    para.push(l.trim()); i++;
  }
  flush();
  return html;
}
// plain text of a piece of Markdown (for word counts, search and page descriptions)
const plain = md => String(md || '').replace(/```[\s\S]*?```/g, ' ').replace(/[#>*_`|\[\]()!-]/g, ' ').replace(/\s+/g, ' ').trim();
module.exports = { render, highlightC, inline, esc, safeUrl, plain };
