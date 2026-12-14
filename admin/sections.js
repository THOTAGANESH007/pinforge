'use strict';
/* The eight parts of every lesson, and the tools that split a pasted article into them and join them back. */
const SECTIONS = [
  { key: 'build', title: 'What you will build', alias: ["what you will build", "what you'll build", 'what we will build', 'goal'] },
  { key: 'simple', title: 'In simple words', alias: ['in simple words', 'simple words', 'the idea', 'in plain words'] },
  { key: 'how', title: 'How it works', alias: ['how it works', 'back story', 'the back story', 'theory', 'behind the scenes'] },
  { key: 'registers', title: 'The registers, explained', alias: ['the registers, explained', 'the registers explained', 'registers explained', 'the registers', 'registers', 'on the lpc1768', 'on the stm32'] },
  { key: 'code', title: 'The code', alias: ['the code', 'code', 'the program', 'program'] },
  { key: 'try', title: 'Try it', alias: ['try it', 'try it in pinforge', 'try it yourself', 'try it in the simulator'] },
  { key: 'mistakes', title: 'Mistakes the simulator catches', alias: ['mistakes the simulator catches', 'common mistakes', 'mistakes'] },
  { key: 'check', title: 'Check yourself', alias: ['check yourself', 'quiz', 'questions', 'test yourself'] },
];
const KEYS = SECTIONS.map(s => s.key);
const norm = s => s.toLowerCase().replace(/[’']/g, "'").replace(/[:.\s]+$/, '').replace(/\s+/g, ' ').trim();
// which section a line starts, or -1: "## The code", "5. The code", "THE CODE:" or "The code" on a line of its own
function headingOf(line) {
  const m = line.match(/^\s*(?:#{1,6}\s*)?(?:\d{1,2}\s*[.)]\s*)?(?:\*\*)?([^*#]{2,60}?)(?:\*\*)?\s*:?\s*$/);
  if (!m) return -1;
  const t = norm(m[1]);
  return SECTIONS.findIndex(s => s.alias.includes(t));
}
// split a whole pasted article: { sections: {key: markdown}, found: [keys], notSorted: [paragraphs], title? }
function sortArticle(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const out = Object.fromEntries(KEYS.map(k => [k, []])), found = new Set(), loose = [];
  let cur = null, inFence = false, title = null;
  for (const l of lines) {
    if (/^\s*```/.test(l)) inFence = !inFence;
    if (!inFence && !/^\s*```/.test(l)) {
      const h = headingOf(l);
      if (h >= 0) { cur = KEYS[h]; found.add(cur); continue; }
      const t = l.match(/^\s*#\s+(.+?)\s*$/);
      if (t && !cur && !title) { title = t[1]; continue; }       // a "# Lesson title" line at the top
      if (/^\s*#{1,6}\s+\S/.test(l) && !cur) { loose.push(l); continue; }
    }
    (cur ? out[cur] : loose).push(l);
  }
  const sections = Object.fromEntries(KEYS.map(k => [k, out[k].join('\n').trim()]));
  // text before the first heading: paragraphs the person sorts by hand. A code block among them fills an empty "The code".
  let notSorted = loose.join('\n').trim().split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  if (!sections.code) {
    const i = notSorted.findIndex(p => /^```/.test(p));
    if (i >= 0) { sections.code = notSorted[i]; found.add('code'); notSorted.splice(i, 1); }
  }
  return { sections, found: KEYS.filter(k => found.has(k) && sections[k]), missing: KEYS.filter(k => !sections[k]), notSorted, title };
}
// the eight sections back into one Markdown article
const joinArticle = s => SECTIONS.filter(x => (s[x.key] || '').trim()).map(x => `## ${x.title}\n\n${s[x.key].trim()}`).join('\n\n') + '\n';
// "---\nkey: value\n---\n" front matter of a lesson file
function parseFile(text) {
  const m = String(text).match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {}; if (m) for (const l of m[1].split('\n')) { const kv = l.match(/^(\w+):\s*(.*)$/); if (kv) meta[kv[1]] = kv[2].trim(); }
  return { meta, body: m ? m[2] : String(text) };
}
const words = s => (String(s || '').replace(/```[\s\S]*?```/g, ' ').match(/[A-Za-z0-9][\w'.-]*/g) || []).length;
module.exports = { SECTIONS, KEYS, headingOf, sortArticle, joinArticle, parseFile, words };
