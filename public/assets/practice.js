/* PinForge Practice pages: fills /practice/ and /practice/progress/ from this browser's progress (localStorage pf-practice, written by the
   simulator when every check of a practice problem passes): {solved: {id: {b, at, first, diff, topic, boards}}, days: {date: n},
   tries: {id: n}, log: [{id, b, t}], potd: {date: 1}}. The problem list is in the page (#pf-data). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var el = document.getElementById('pf-data'), root = $('[data-practice]');
  if (!el || !root) return;
  var DATA = JSON.parse(el.textContent), P = DATA.problems, BY = {};
  P.forEach(function (p) { BY[p.id] = p; });
  var SHORT = {}; DATA.boards.forEach(function (b) { SHORT[b.id] = b.short; });
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  };
  function load() {
    var d; try { d = JSON.parse(store.get('pf-practice') || '{}') || {}; } catch (e) { d = {}; }
    d.solved = d.solved || {}; d.days = d.days || {}; d.tries = d.tries || {}; d.log = d.log || []; d.potd = d.potd || {};
    return d;
  }
  var D = load();
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var dayKey = function (t) { var x = new Date(t); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
  var NOW = Date.now(), TODAY = dayKey(NOW), YEAR = TODAY.slice(0, 4);
  var DAY = 864e5;
  // the problem of the day: the same rule as the simulator (src/ui/problem-mode.js pfPotd)
  function potd(day) { var a = day.split('-').map(Number); return P[Math.floor(Date.UTC(a[0], a[1] - 1, a[2]) / DAY) % P.length]; }
  function streak() { var t = NOW, n = 0; if (!D.days[dayKey(t)]) t -= DAY; while (D.days[dayKey(t)]) { n++; t -= DAY; } return n; }
  function longest() {
    var ks = Object.keys(D.days).sort(), best = 0, run = 0, prev = null;
    ks.forEach(function (k) { var t = Date.parse(k + 'T12:00:00'); run = prev != null && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1; prev = t; if (run > best) best = run; });
    return best;
  }
  function activeDays(year) { return Object.keys(D.days).filter(function (k) { return k.indexOf(year) === 0; }).length; }
  function boardsOf(s) { var b = s.boards || {}; if (s.b) b[s.b] = 1; return Object.keys(b); }
  function level(n) { return !n ? 0 : n === 1 ? 1 : n === 2 ? 2 : 3; }
  function lastBoard(p) { var b = store.get('pf-board'); return p.boards.indexOf(b) >= 0 ? b : p.boards[0]; }
  var goal = function (a) { return a < 50 ? 50 : a < 100 ? 100 : 300; };
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  if (root.getAttribute('data-practice') === 'list') listPage(); else progressPage();

  // ---------- /practice/
  function listPage() {
    var rows = all('.px-row'), topic = '', q = $('#pxq'), fd = $('#pxd'), fs = $('#pxs'), fb = $('#pxb');
    var st = function (id) { return D.solved[id] ? 'solved' : D.tries[id] ? 'tried' : 'todo'; };
    rows.forEach(function (r) {
      var id = r.getAttribute('data-p'), s = st(id), m = $('.px-st', r);
      m.setAttribute('data-s', s === 'todo' ? '' : s);
      m.setAttribute('aria-label', s === 'solved' ? 'Solved' : s === 'tried' ? 'Tried' : 'Not tried');
      if (s === 'solved') m.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
    });
    function href() {
      rows.forEach(function (r) {
        var p = BY[r.getAttribute('data-p')], b = fb.value && p.boards.indexOf(fb.value) >= 0 ? fb.value : lastBoard(p);
        r.href = '/simulator/?problem=' + p.id + '&board=' + b;
      });
    }
    function apply() {
      var words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean), n = 0;
      rows.forEach(function (r) {
        var id = r.getAttribute('data-p'), s = r.getAttribute('data-search');
        var ok = (!topic || r.getAttribute('data-topic') === topic) && (!fd.value || r.getAttribute('data-diff') === fd.value) &&
          (!fs.value || st(id) === fs.value) && (!fb.value || (' ' + r.getAttribute('data-boards') + ' ').indexOf(' ' + fb.value + ' ') >= 0) &&
          words.every(function (w) { return s.indexOf(w) >= 0; });
        r.hidden = !ok; if (ok) n++;
      });
      $('#pxnone').hidden = n > 0;
      $('#pxcount').textContent = 'Showing ' + n + ' of ' + rows.length + ' problems';
      href();
    }
    all('.px-topics button').forEach(function (b) {
      b.addEventListener('click', function () {
        topic = b.getAttribute('data-topic');
        all('.px-topics button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        apply();
      });
    });
    [q, fd, fs, fb].forEach(function (x) { x.addEventListener(x === q ? 'input' : 'change', apply); });
    fb.addEventListener('change', function () { if (fb.value) store.set('pf-board', fb.value); });
    apply();
    // this month, and the last 7 days on a phone
    var now = new Date(NOW), y = now.getFullYear(), m = now.getMonth(), first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, nd = new Date(y, m + 1, 0).getDate();
    var cal = $('#pxcal'), html = '';
    for (var i = 0; i < lead; i++) html += '<span class="e"></span>';
    for (var d = 1; d <= nd; d++) {
      var k = y + '-' + pad(m + 1) + '-' + pad(d), c = D.days[k] || 0;
      html += '<span' + (c ? ' data-l="' + level(c) + '"' : '') + (k === TODAY ? ' class="today" aria-current="date"' : '') + ' title="' + k + (c ? ': ' + c + ' solved' : '') + '">' + d + '</span>';
    }
    cal.insertAdjacentHTML('beforeend', html);
    $('#pxmon').textContent = MONTHS[m] + ' ' + y;
    var wk = '', DN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    for (var j = 6; j >= 0; j--) {
      var t = NOW - j * DAY, kk = dayKey(t), cc = D.days[kk] || 0;
      wk += '<div>' + DN[new Date(t).getDay()] + '<span' + (cc ? ' data-l="' + level(cc) + '"' : '') + (kk === TODAY ? ' class="today"' : '') + '>' + new Date(t).getDate() + '</span></div>';
    }
    $('#pxweek').innerHTML = wk;
    var s = streak();
    $('#pxstreak').textContent = s ? s + ' day streak' : '';
    $('#pxcalnote').textContent = D.days[TODAY] ? 'Today is done. Come back tomorrow to keep the streak.' : s ? 'Solve one problem today to make it ' + (s + 1) + ' days.' : 'Solve one problem today to start a streak.';
    // problem of the day
    var pd = potd(TODAY);
    $('#pxpotdt').textContent = pd.title;
    $('#pxpotdm').textContent = pd.diff + ' · ' + pd.topic + ' · ' + (pd.boards.length > 1 ? 'any board' : SHORT[pd.boards[0]] + ' only') + (D.potd[TODAY] ? ' · solved today' : '');
    $('#pxpotdgo').href = '/simulator/?problem=' + pd.id + '&board=' + lastBoard(pd);
    if (D.potd[TODAY]) $('#pxpotdgo').textContent = 'Solve it again';
    var a = activeDays(YEAR);
    $('#pxbadge').textContent = a ? YEAR + ': ' + a + ' of ' + goal(a) + ' active days' : '50 active days in a year earn the first one';
  }

  // ---------- /practice/progress/
  function progressPage() {
    var solved = Object.keys(D.solved).filter(function (id) { return BY[id]; }), n = solved.length;
    var C = 2 * Math.PI * 46, ring = $('#pxring');
    ring.setAttribute('stroke-dasharray', (C * n / P.length).toFixed(1) + ' ' + C.toFixed(1));
    $('#pxsolved').textContent = n;
    var set = function (k, v, w) { var x = $('[data-x="' + k + '"]'); if (x) x.textContent = v; var b = $('[data-x="' + k.replace('-', 'bar-') + '"]'); if (b) b.style.width = w + '%'; };
    var pc = function (a, b) { return b ? Math.round(a * 100 / b) : 0; };
    ['Easy', 'Medium', 'Hard'].forEach(function (d) {
      var t = P.filter(function (p) { return p.diff === d; }).length, s = solved.filter(function (id) { return BY[id].diff === d; }).length;
      set('d-' + d, s + '/' + t, pc(s, t));
    });
    DATA.topics.forEach(function (tp) {
      var t = P.filter(function (p) { return p.topic === tp; }).length, s = solved.filter(function (id) { return BY[id].topic === tp; }).length;
      set('t-' + tp, s + '/' + t, pc(s, t));
    });
    DATA.boards.forEach(function (b) {
      var t = P.filter(function (p) { return p.boards.indexOf(b.id) >= 0; }).length, s = solved.filter(function (id) { return boardsOf(D.solved[id]).indexOf(b.id) >= 0; }).length;
      set('b-' + b.id, s + '/' + t, pc(s, t));
    });
    $('#pxfirst').textContent = 'Solved on the first try: ' + solved.filter(function (id) { return D.solved[id].first; }).length;
    var s = streak(), a = activeDays(YEAR), g = goal(a), lg = longest();
    $('#pxst').textContent = s;
    $('#pxstnote').textContent = D.days[TODAY] ? 'Today is done. Solve one tomorrow to keep it.' : s ? 'Solve one problem today to keep it.' : 'Solve one problem today to start a streak.';
    $('#pxactl').textContent = 'Active days in ' + YEAR;
    $('#pxact').textContent = a + ' of ' + g;
    $('#pxactn').textContent = a >= 300 ? 'You earned every Days badge this year.' : (g - a) + ' more ' + (g - a === 1 ? 'day' : 'days') + ' for the ' + g + ' Days badge';
    $('#pxactbar').style.width = Math.min(100, pc(a, g)) + '%';
    $('#pxlong').innerHTML = 'Longest streak: <b>' + lg + (lg === 1 ? ' day' : ' days') + '</b>';
    // the past year, one square a day, weeks as columns (Monday on top)
    var end = new Date(NOW); end.setHours(12, 0, 0, 0);
    var start = new Date(end.getTime() - 364 * DAY); start = new Date(start.getTime() - ((start.getDay() + 6) % 7) * DAY);
    var heat = '', months = '', total = 0, act = 0, col = 0, lastM = -1;
    for (var t = start.getTime(); t <= end.getTime() + 6 * DAY; t += DAY) {
      var dd = new Date(t), k = dayKey(t), c = D.days[k] || 0, wd = (dd.getDay() + 6) % 7;
      if (wd === 0) { var mm = dd.getMonth(); months += '<span>' + (mm !== lastM && dd.getDate() <= 7 ? MONTHS[mm].slice(0, 3) : '') + '</span>'; if (dd.getDate() <= 7) lastM = mm; col++; }
      if (t > end.getTime()) { heat += '<span class="x"></span>'; continue; }
      total += c; if (c) act++;
      heat += '<span' + (c ? ' data-l="' + (c === 1 ? 1 : c === 2 ? 2 : c <= 4 ? 3 : 4) + '"' : '') + ' title="' + k + ': ' + (c ? c + ' solved' : 'nothing') + '"></span>';
    }
    var hm = $('#pxheat'), mo = $('#pxmonths'), cols = 'repeat(' + col + ', minmax(9px, 1fr))';
    hm.innerHTML = heat; mo.innerHTML = months; hm.style.gridTemplateColumns = cols; mo.style.gridTemplateColumns = cols;
    var hw = $('#pxheatw'); hw.scrollLeft = hw.scrollWidth;   // on a phone the latest weeks show first
    $('#pxyt').textContent = total + (total === 1 ? ' problem' : ' problems') + ' solved in the past year';
    $('#pxys').textContent = act + ' active days · longest streak ' + lg + ' · current streak ' + s;
    // badges
    var b = [];
    [50, 100, 300].forEach(function (x) { b.push({ on: a >= x, ic: x, t: x + ' Days ' + YEAR, s: a >= x ? 'Earned' : a + ' of ' + x + ' days' }); });
    var mk = YEAR + '-' + TODAY.slice(5, 7), md = new Date(+YEAR, +TODAY.slice(5, 7), 0).getDate(), pdn = Object.keys(D.potd).filter(function (k) { return k.indexOf(mk) === 0; }).length;
    b.push({ on: pdn >= md, ic: MONTHS[+TODAY.slice(5, 7) - 1].slice(0, 3), t: MONTHS[+TODAY.slice(5, 7) - 1] + ' daily badge', s: 'Problem of the day: ' + pdn + ' of ' + md + ' days' });
    b.push({ on: false, ic: 'K', t: 'Knight', s: 'Top 25 % in contests · coming soon' });
    b.push({ on: false, ic: 'G', t: 'Guardian', s: 'Top 5 % in contests · coming soon' });
    $('#pxbadges').innerHTML = b.map(function (x) { return '<div class="px-badge' + (x.on ? ' on' : '') + '"><span class="ic">' + esc(x.ic) + '</span><span><b>' + esc(x.t) + '</b><small>' + esc(x.s) + '</small></span></div>'; }).join('');
    // recent solves
    var log = D.log.filter(function (x) { return BY[x.id]; }).slice(0, 10);
    if (!log.length && n) log = solved.map(function (id) { return { id: id, b: D.solved[id].b, t: Date.parse(D.solved[id].at + 'T12:00:00') }; }).sort(function (x, y) { return y.t - x.t; }).slice(0, 10);
    var when = function (t) { var k = dayKey(t); if (k === TODAY) return 'Today'; if (k === dayKey(NOW - DAY)) return 'Yesterday'; var x = new Date(t); return MONTHS[x.getMonth()].slice(0, 3) + ' ' + x.getDate(); };
    if (log.length) $('#pxrecent').innerHTML = log.map(function (x) {
      var p = BY[x.id];
      return '<a href="/simulator/?problem=' + p.id + '&amp;board=' + x.b + '"><span>' + esc(p.title) + '</span><span class="px-d" data-d="' + p.diff + '">' + p.diff + '</span><span>on ' + esc(SHORT[x.b] || x.b) + '</span><span>' + when(x.t) + '</span></a>';
    }).join('');
    $('#pxreset').addEventListener('click', function () {
      if (!window.confirm('Clear the practice progress saved in this browser? Your solved problems, streak and badges here will be gone.')) return;
      store.set('pf-practice', null); location.reload();
    });
  }
})();
