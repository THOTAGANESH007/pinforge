// The Practice pages of the website: /practice/ (every problem, by topic, with filters) and /practice/progress/ (what this browser has
// solved: counts, streak, active days, badges). The problem list comes from the simulator's own data (src/ui/problems-data.js and
// practice-data.js, loaded in a sandbox), so the website and the checks never disagree. Progress is filled in by site/practice.js.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');

function loadProblems() {
  const ctx = {}; vm.createContext(ctx);
  const src = ['problems-data.js', 'practice-data.js'].map(f => fs.readFileSync(path.join(ROOT, 'src/ui', f), 'utf8')).join('\n;\n');
  vm.runInContext(src + '\n;this.__META=PRACTICE_META;this.__PRB=PRB;', ctx);
  const boardName = b => ctx.__PRB[b].short;
  const list = ctx.__META.map(m => ({ id: m.id, n: m.n, title: m.title, topic: m.topic, diff: m.diff, boards: m.boards.slice(), why: m.why || '' }));
  for (const p of list) if (!p.boards.length) throw new Error('practice problem ' + p.id + ' has no board');
  return { list, boards: Object.keys(ctx.__PRB).map(b => ({ id: b, short: boardName(b), name: ctx.__PRB[b].name })) };
}

// the topics in the order a course teaches them
const TOPICS = ['GPIO', 'Timers', 'Interrupts', 'UART', 'PWM', 'ADC and DAC', 'I2C', 'SPI', 'Watchdog and power', 'Bits and bytes', 'Strings and parsing', 'Data structures', 'Checksums and framing', 'Algorithms and control'];

module.exports = function practicePages({ page, siteHeader, wrap, esc, FOOTER }) {
  const { list, boards } = loadProblems();
  const topics = TOPICS.filter(t => list.some(p => p.topic === t)).concat([...new Set(list.map(p => p.topic))].filter(t => !TOPICS.includes(t)));
  const short = Object.fromEntries(boards.map(b => [b.id, b.short]));
  const check = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
  const arrow = '<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"></path></svg>';
  const data = { problems: list, boards, topics };
  const script = '<script src="/assets/practice.js" defer></script>';

  // ---------- /practice/
  const rows = list.map(p => {
    const bd = p.boards.length > 1 ? p.boards.map(b => `<span>${esc(short[b])}</span>`).join('') : `<span class="only" title="${esc('Only on ' + short[p.boards[0]] + ': ' + p.why)}">${esc(short[p.boards[0]])} only</span>`;
    return `<a class="px-row" data-p="${p.id}" data-topic="${esc(p.topic)}" data-diff="${p.diff}" data-boards="${p.boards.join(' ')}" data-search="${esc((p.n + ' ' + p.title + ' ' + p.topic).toLowerCase())}" href="/simulator/?problem=${p.id}&amp;board=${p.boards[0]}">
<span><span class="px-st" data-s="" aria-label="Not tried"></span></span>
<span><b>${p.n}. ${esc(p.title)}</b><span class="px-sub">${esc(p.topic)} · ${p.boards.length > 1 ? 'any board' : esc(short[p.boards[0]]) + ' only'}</span></span>
<span class="px-tp">${esc(p.topic)}</span>
<span class="px-bd">${bd}</span>
<span class="px-d" data-d="${p.diff}">${p.diff}</span>
</a>`;
  }).join('\n');
  const topicBtns = [`<button type="button" data-topic="" aria-pressed="true">All topics<i>${list.length}</i></button>`]
    .concat(topics.map(t => `<button type="button" data-topic="${esc(t)}" aria-pressed="false">${esc(t)}<i>${list.filter(p => p.topic === t).length}</i></button>`)).join('');
  const sel = (id, label, opts) => `<label class="px-sel" for="${id}">${label}<select id="${id}">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>`;
  const dows = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<b>${d}</b>`).join('');
  const listBody = `${siteHeader('practice', 'learn')}
<main class="px-main" data-practice="list">
<div class="px-top">
<div><h1 class="hd">Practice</h1>
<p>Real firmware problems, checked on a simulated board. Solve each one on the board you like: the same problem, the same checks, on the LPC1768 or the STM32 Blue Pill.</p></div>
<a class="px-link" href="/practice/progress/">My progress →</a>
</div>
<div class="px-grid">
<div class="px-left">
<span class="px-lbl" id="pxtl">Topics</span>
<div class="px-topics" role="group" aria-labelledby="pxtl">${topicBtns}</div>
<div class="px-filters">
<label class="px-search"><svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" style="color: var(--v4b5b55)"><circle cx="7" cy="7" r="4.2"></circle><path d="M10.2 10.2l3.6 3.6"></path></svg><span style="position: absolute; left: -9999px">Search problems</span><input id="pxq" type="search" placeholder="Search problems" autocomplete="off"></label>
${sel('pxd', 'Difficulty', [['', 'All'], ['Easy', 'Easy'], ['Medium', 'Medium'], ['Hard', 'Hard']])}
${sel('pxs', 'Status', [['', 'All'], ['solved', 'Solved'], ['tried', 'Tried'], ['todo', 'Not tried']])}
${sel('pxb', 'Board', [['', 'Any']].concat(boards.map(b => [b.id, esc(b.short)])))}
</div>
<div class="px-list">
<div class="px-head" aria-hidden="true"><span>Status</span><span>Problem</span><span>Topic</span><span>Boards</span><span>Difficulty</span></div>
<div id="pxrows">
${rows}
</div>
<p class="px-empty" id="pxnone" hidden>No problem matches. Try another topic or clear the search.</p>
<div class="px-foot"><span id="pxcount">Showing ${list.length} of ${list.length} problems</span><span>More problems every week</span></div>
</div>
</div>
<aside class="px-side" aria-label="Your practice">
<div class="px-card">
<span class="px-kick" style="color: var(--v7fb7ff)">Weekly contests</span>
<h3>Contests <span class="px-soon">Coming soon</span></h3>
<p>Every week: 4 problems in 90 minutes, on any board. Everyone starts at a rating of 1,500 and only contests change it. Knight: the top 25 %, Guardian: the top 5 %, both from 1,600 up. Practice never changes your rating.</p>
</div>
<div class="px-card">
<div class="px-calhd"><b id="pxmon">This month</b><span id="pxstreak"></span></div>
<div class="px-cal" id="pxcal">${dows}</div>
<div class="px-week" id="pxweek"></div>
<p class="px-calnote" id="pxcalnote">Solve one problem today to start a streak.</p>
</div>
<div class="px-card" id="pxpotd">
<span class="px-kick" style="color: var(--vc2410c)">Problem of the day</span>
<h3 id="pxpotdt">${esc(list[0].title)}</h3>
<p id="pxpotdm">${list[0].diff} · ${esc(list[0].topic)}</p>
<a class="px-btn sec" id="pxpotdgo" href="/simulator/?problem=${list[0].id}">Solve it</a>
</div>
<div class="px-card"><a class="px-arrow" href="/practice/progress/#badges"><span><b>Badges</b><small id="pxbadge">50 active days in a year earn the first one</small></span>${arrow}</a></div>
</aside>
</div>
</main>
${FOOTER}
${script}`;
  page('practice/index.html', { title: 'Practice · PinForge', css: ['courses', 'practice'], bg: 'var(--vf6f8f7)', body: wrap(listBody), data,
    desc: 'Firmware practice problems checked on a simulated LPC1768 or STM32 Blue Pill: GPIO, timers, interrupts, UART, PWM, ADC, I2C, SPI and watchdogs.' });

  // ---------- /practice/progress/
  const ringR = 46, C = 2 * Math.PI * ringR;
  const diffBar = d => `<div class="px-bar"><div><span class="px-d" data-d="${d}">${d}</span><span data-x="d-${d}">0/${list.filter(p => p.diff === d).length}</span></div><div class="px-track"><i data-x="dbar-${d}" style="width: 0%; background: var(--${d === 'Easy' ? 'v0e6b4f' : d === 'Medium' ? 'v8a4a1c' : 'vb42318'})"></i></div></div>`;
  const topicRows = topics.map(t => `<div class="px-bar"><div><span>${esc(t)}</span><span data-x="t-${esc(t)}">0/${list.filter(p => p.topic === t).length}</span></div><div class="px-track"><i data-x="tbar-${esc(t)}" style="width: 0%"></i></div></div>`).join('');
  const boardRows = boards.map(b => `<div class="px-bar"><div><span>${esc(b.name)}</span><span data-x="b-${b.id}">0/${list.filter(p => p.boards.includes(b.id)).length}</span></div><div class="px-track"><i data-x="bbar-${b.id}" style="width: 0%"></i></div></div>`).join('');
  const progBody = `${siteHeader('practice', 'learn')}
<main class="px-main" data-practice="progress">
<div class="px-top">
<div><a class="px-link" href="/practice/" style="font-size: 14px">← Practice</a><h1 class="hd" style="margin-top: 6px">My progress</h1>
<p>Saved in this browser until accounts are ready. Solving a problem again on another board counts for that board, and keeps your streak.</p></div>
</div>
<div class="px-pg">
<div class="px-card">
<span class="px-lbl">Problems solved</span>
<div class="px-ring">
<svg width="112" height="112" viewBox="0 0 112 112" aria-hidden="true"><circle cx="56" cy="56" r="${ringR}" fill="none" stroke="var(--veef3f0)" stroke-width="9"/><circle id="pxring" cx="56" cy="56" r="${ringR}" fill="none" stroke="var(--v0e6b4f)" stroke-width="9" stroke-linecap="round" stroke-dasharray="0 ${C.toFixed(1)}" transform="rotate(-90 56 56)"/><text x="56" y="55" text-anchor="middle" style="font: 800 26px Archivo, sans-serif; fill: var(--v10201a)" id="pxsolved">0</text><text x="56" y="74" text-anchor="middle" style="font: 12px Inter, sans-serif; fill: var(--v4b5b55)">of ${list.length}</text></svg>
<div class="px-bars">${['Easy', 'Medium', 'Hard'].map(diffBar).join('')}</div>
</div>
<p class="px-note" id="pxfirst">Solved on the first try: 0</p>
</div>
<div class="px-card">
<span class="px-lbl">Streak and active days</span>
<div style="display: flex; align-items: baseline; gap: 8px"><span class="px-big" id="pxst">0</span><b style="font-size: 18px">days</b></div>
<p id="pxstnote" style="margin-top: 6px">Solve one problem today to start a streak.</p>
<div class="px-bar" style="margin-top: 16px"><div><span id="pxactl">Active days this year</span><span id="pxact">0 of 50</span></div><div class="px-track"><i id="pxactbar" style="width: 0%"></i></div></div>
<p class="px-note" id="pxactn" style="margin-top: 6px">50 active days earn the 50 Days badge</p>
<p class="px-note" id="pxlong" style="margin-top: 4px">Longest streak: 0 days</p>
</div>
<div class="px-card">
<span class="px-lbl">Contest rating</span>
<div style="display: flex; align-items: baseline; gap: 10px"><span class="px-big">1,500</span><span class="px-soon">Contests coming soon</span></div>
<p style="margin-top: 10px">Everyone starts at 1,500. Weekly contests move it up or down, like on LeetCode: a good rank against strong players raises it most. Practice problems never change it.</p>
<p class="px-note">Knight: top 25 % and 1,600 or more. Guardian: top 5 % and 1,600 or more.</p>
</div>
</div>
<div class="px-card px-sec">
<div class="px-rowhd"><h2 class="px-h2" id="pxyt">Problems solved in the past year</h2><span id="pxys"></span></div>
<div class="px-heatw" id="pxheatw"><div class="px-months" id="pxmonths"></div>
<div class="px-heat" id="pxheat" role="img" aria-label="Days with solved problems in the past year"></div></div>
<div class="px-leg">Less <span></span><span data-l="1"></span><span data-l="2"></span><span data-l="3"></span><span data-l="4"></span> More</div>
</div>
<div class="px-pg2">
<div class="px-card"><h2 class="px-h2" style="margin-bottom: 14px">Solved by topic</h2><div class="px-bars">${topicRows}</div></div>
<div class="px-card"><h2 class="px-h2" style="margin-bottom: 14px">Solved by board</h2><div class="px-bars">${boardRows}</div>
<p class="px-note">A problem counts for each board you solve it on.</p></div>
</div>
<div class="px-card px-sec" id="badges">
<div class="px-rowhd"><h2 class="px-h2">Badges</h2><span>Days badges count the days in a calendar year on which you solved at least one problem.</span></div>
<div class="px-badges" id="pxbadges"></div>
</div>
<div class="px-card px-sec">
<div class="px-rowhd"><h2 class="px-h2">Recent solves</h2><button type="button" class="px-reset" id="pxreset">Clear my progress</button></div>
<div class="px-recent" id="pxrecent"><p style="margin: 0; color: var(--v4b5b55)">Nothing solved yet. <a href="/practice/">Pick a problem</a>.</p></div>
</div>
</main>
${FOOTER}
${script}`;
  page('practice/progress/index.html', { title: 'My progress · Practice · PinForge', css: ['courses', 'practice'], bg: 'var(--vf6f8f7)', body: wrap(progBody), data,
    desc: 'Your PinForge practice progress: problems solved, streak, active days and badges.' });
  return list;
};
module.exports.loadProblems = loadProblems;
