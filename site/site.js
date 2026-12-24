/* PinForge website: theme switch, open/close lists, course filters, saved progress and the New project dialog.
   Progress lives in this browser (localStorage "pf-progress": { courseSlug: ["1.1", "2.7", ...] }); the simulator adds a lab when its checks pass. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  // ---------- theme ----------
  // html[data-pf-theme] (not data-theme: a page viewer may set that one on every page it loads)
  function theme() { return document.documentElement.getAttribute('data-pf-theme') === 'dark' ? 'dark' : 'light'; }
  function labelToggles() {
    all('[data-pf-toggle]').forEach(function (b) {
      b.setAttribute('aria-label', theme() === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme');
      b.setAttribute('title', theme() === 'dark' ? 'Light theme' : 'Dark theme');
    });
  }
  function setTheme(t) { document.documentElement.setAttribute('data-pf-theme', t); store.set('pf-theme', t); labelToggles(); }

  // ---------- a small message at the bottom of the screen ----------
  var toastTimer;
  function toast(msg) {
    var t = $('#pf-toast');
    if (!t) { t = document.createElement('div'); t.id = 'pf-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.className = 'show';
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.className = ''; }, 2600);
  }

  // ---------- open / close lists (course modules, module steps) ----------
  function accIds() { return all('[data-acc]').map(function (b) { return b.getAttribute('data-acc'); }); }
  function isOpen(id) { var b = $('[data-acc="' + id + '"]'); return b && b.getAttribute('aria-expanded') === 'true'; }
  function setOpen(id, on) {
    all('[data-open="' + id + '"]').forEach(function (x) { x.hidden = !on; });
    all('[data-closed="' + id + '"]').forEach(function (x) { x.hidden = on; });
    var b = $('[data-acc="' + id + '"]'); if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
  }
  function accLabel() { var ids = accIds(); all('[data-acc-all]').forEach(function (a) { a.textContent = ids.length && ids.every(isOpen) ? 'Collapse all' : 'Expand all'; }); }

  // ---------- courses page: type tabs and search ----------
  var cat = 'all';
  function filterCourses() {
    var q = ($('[data-search-input]') || {}).value || ''; q = q.trim().toLowerCase();
    var n = 0;
    all('div[data-cat]').forEach(function (d) {
      var on = (cat === 'all' || d.getAttribute('data-cat') === cat) && (!q || (d.getAttribute('data-search') || '').indexOf(q) >= 0);
      d.hidden = !on; if (on) n++;
    });
    all('.pf-count').forEach(function (c) { c.textContent = n + (n === 1 ? ' course' : ' courses'); });
    var nr = $('[data-noresults]'); if (nr) nr.hidden = n > 0;
  }

  // ---------- progress ----------
  var DATA = null; try { var el = $('#pf-data'); if (el) DATA = JSON.parse(el.textContent); } catch (e) {}
  function progress() { try { return JSON.parse(store.get('pf-progress') || '{}') || {}; } catch (e) { return {}; } }
  function doneSet(slug) { var p = progress()[slug] || []; var s = {}; p.forEach(function (n) { s[n] = true; }); return s; }
  function setDone(slug, n, on) {
    var p = progress(), a = (p[slug] || []).filter(function (x) { return x !== n; });
    if (on) a.push(n);
    p[slug] = a; store.set('pf-progress', JSON.stringify(p));
    var last = {}; try { last = JSON.parse(store.get('pf-last') || '{}'); } catch (e) {}
    if (on) { last.course = slug; store.set('pf-last', JSON.stringify(last)); }
  }
  // counts are out of every lesson in the course; the next lesson is the first open one not done
  function stats(c) {
    var done = doneSet(c.slug), open = c.lessons.filter(function (l) { return l.open; });
    var d = c.lessons.filter(function (l) { return done[l.n]; }).length;
    var next = open.filter(function (l) { return !done[l.n]; })[0] || null;
    return { done: done, open: open, d: d, t: c.lessons.length, next: next };
  }
  function scopeStats(c, scope, st) {
    if (scope === 'course') return { d: st.d, t: st.t, next: st.next };
    var ls;
    if (scope.indexOf('ls:') === 0) { var want = {}; scope.slice(3).split(',').forEach(function (n) { want[n] = 1; }); ls = c.lessons.filter(function (l) { return want[l.n]; }); }
    else { var mn = +scope.split(':')[1]; ls = c.lessons.filter(function (l) { return l.m === mn; }); }
    var d = ls.filter(function (l) { return st.done[l.n]; }).length;
    return { d: d, t: ls.length, next: ls.filter(function (l) { return !st.done[l.n]; })[0] || null };
  }
  function pct(d, t) { return t ? Math.round(d * 100 / t) : 0; }
  function fmt(f, d, t) { return f.replace('{d}', d).replace('{t}', t); }

  function applyCourse(c, firstRun) {
    var st = stats(c);
    // lesson rows: done, up next or still to do
    all('[data-ls]').forEach(function (row) {
      var n = row.getAttribute('data-ls'), state = st.done[n] ? 'done' : (st.next && st.next.n === n ? 'next' : 'todo');
      all('[data-st]', row).forEach(function (x) { x.hidden = x.getAttribute('data-st') !== state; });
      row.classList.toggle('pf-next', state === 'next');
    });
    all('[data-sls]').forEach(function (row) { var x = $('[data-st="done"]', row); if (x) x.hidden = !st.done[row.getAttribute('data-sls')]; });
    // bars, counts and percentages
    all('[data-bar]').forEach(function (b) {
      var sc = b.getAttribute('data-bar'); if (sc.indexOf('course:') === 0) return;
      var s = scopeStats(c, sc, st);
      $('[data-fill]', b).style.width = pct(s.d, s.t) + '%';
      $('[data-text]', b).textContent = fmt(b.getAttribute('data-fmt'), s.d, s.t);
    });
    all('[data-pct]').forEach(function (x) { var s = scopeStats(c, x.getAttribute('data-pct'), st); x.textContent = pct(s.d, s.t) + '%'; });
    all('[data-fillpct]').forEach(function (x) { var s = scopeStats(c, x.getAttribute('data-fillpct'), st); x.style.width = pct(s.d, s.t) + '%'; });
    all('[data-count]').forEach(function (x) { var s = scopeStats(c, x.getAttribute('data-count'), st); x.textContent = fmt(x.getAttribute('data-fmt'), s.d, s.t); });
    // module chips: Done / In progress
    all('[data-mchip]').forEach(function (x) {
      var v = x.getAttribute('data-mchip'), s = scopeStats(c, v.indexOf(':') > 0 ? v : 'mod:' + v, st), state = s.t && s.d === s.t ? 'done' : (s.d ? 'progress' : '');
      all('[data-v]', x).forEach(function (ch) { ch.hidden = ch.getAttribute('data-v') !== state; });
    });
    // Continue / Start buttons
    all('[data-cont]').forEach(function (a) {
      var s = scopeStats(c, a.getAttribute('data-cont'), st), lab = $('[data-label]', a) || a, short = a.hasAttribute('data-short');
      if (s.next) {
        a.href = s.next.go;
        lab.textContent = (s.d ? 'Continue ' : 'Start ') + (short ? '' : 'lesson ') + s.next.n;
      } else {
        a.href = c.url;
        lab.textContent = !s.t ? 'Back to the course' : s.d >= s.t ? 'All lessons done' : 'Free lessons done';
      }
    });
    all('[data-now]').forEach(function (x) {
      if (!st.next) { x.textContent = 'You finished every free lesson'; return; }
      var m = c.modules.filter(function (m) { return m.n === st.next.m; })[0];
      x.textContent = (st.d ? 'Now on Module ' : 'Start with Module ') + m.n + ' · ' + m.title;
    });
    all('[data-upnext]').forEach(function (x) {
      var s = scopeStats(c, x.getAttribute('data-upnext'), st);
      x.textContent = s.next ? 'Up next: ' + s.next.n + ' ' + s.next.title : 'Every lesson in this module is done';
    });
    all('[data-mdone]').forEach(function (x) { var s = scopeStats(c, 'mod:' + x.getAttribute('data-mdone'), st); x.hidden = !(s.t && s.d === s.t); });
    // course page: open the module you are on; module page: open the step you are on
    if (firstRun && st.next) {
      var openId = null;
      if (DATA.page === 'course') openId = 'm' + st.next.m;
      else { var row = $('[data-ls="' + st.next.n + '"]'), box = row && row.closest('[data-open]'); if (box) openId = box.getAttribute('data-open'); }
      if (openId && accIds().indexOf(openId) >= 0) { accIds().forEach(function (id) { setOpen(id, id === openId); }); accLabel(); }
    }
    // lesson page: Mark as done
    all('[data-markdone]').forEach(function (b) {
      var on = !!st.done[b.getAttribute('data-markdone')];
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      ($('[data-label]', b) || b).textContent = on ? 'Done · undo' : 'Mark as done';
    });
  }
  function applyCourses(list) {
    var last = {}; try { last = JSON.parse(store.get('pf-last') || '{}'); } catch (e) {}
    var banner = null;
    list.forEach(function (c) {
      var st = stats(c);
      var b = $('[data-bar="course:' + c.slug + '"]');
      if (b) {
        b.style.display = st.d ? '' : 'none';
        $('[data-fill]', b).style.width = pct(st.d, st.t) + '%';
        $('[data-text]', b).textContent = fmt(b.getAttribute('data-fmt'), st.d, c.lessons.length);
      }
      var btn = $('[data-cardbtn="' + c.slug + '"]');
      if (btn && st.d) { btn.textContent = 'Continue'; btn.href = c.url; }
      if (st.d && (!banner || last.course === c.slug)) banner = { c: c, st: st };
    });
    var el = $('[data-banner]');
    if (el && banner) {
      var c = banner.c, st = banner.st, n = st.next;
      $('[data-b="title"]', el).textContent = c.title;
      var m = n && c.modules.filter(function (m) { return m.n === n.m; })[0];
      $('[data-b="next"]', el).textContent = n ? 'Module ' + m.n + ', ' + m.title + ' · Next: ' + n.n + ' “' + n.title + '”, ' + n.minutes + ' min ' + (n.type === 'lab' ? 'lab' : n.type === 'article' ? 'lesson' : 'video') : 'Every free lesson is done';
      $('[data-b="fill"]', el).style.width = pct(st.d, c.lessons.length) + '%';
      $('[data-b="count"]', el).textContent = st.d + ' of ' + c.lessons.length + ' lessons';
      $('[data-b="go"]', el).href = c.url;
      el.hidden = false;
    }
  }
  function applyProgress(firstRun) {
    if (!DATA) return;
    if (DATA.course) applyCourse(DATA.course, firstRun);
    if (DATA.courses) applyCourses(DATA.courses);
  }

  // ---------- New project dialog: pick a board and a name; the project starts blank (examples are on the Community page) ----------
  function newProject() {
    var create = $('[data-create]'); if (!create || !all('[data-board]').length) return;
    var board = 'bluepill';
    function pick(b) {
      board = b;
      all('[data-board]').forEach(function (x) {
        var on = x.getAttribute('data-board') === b;
        x.setAttribute('aria-checked', on ? 'true' : 'false');
        x.style.border = on ? '2px solid var(--v0e6b4f)' : '';
        x.style.boxShadow = on ? '0 0 0 4px var(--ve3f1eb)' : '';
        var mark = $('[data-selmark]');
        if (on && mark && mark.parentNode !== x) x.insertBefore(mark, x.firstChild);
      });
    }
    all('[data-board]').forEach(function (x) { x.addEventListener('click', function () { pick(x.getAttribute('data-board')); }); });
    function target() {
      var p = new URLSearchParams(); p.set('board', board); p.set('start', 'blank');
      var name = ($('#pn') || {}).value; if (name && name.trim()) p.set('name', name.trim().slice(0, 60));
      return '/simulator/?' + p.toString();
    }
    create.addEventListener('click', function (e) { e.preventDefault(); location.href = target(); });
    create.addEventListener('focus', function () { create.href = target(); });
    create.addEventListener('mouseenter', function () { create.href = target(); });
    pick(board);
  }

  // ---------- Community: the Examples section, filtered by board (buttons) and by the search box ----------
  function communityExamples() {
    var cards = all('[data-ex]'); if (!cards.length) return;
    var q = new URLSearchParams(location.search), board = q.get('board') || '', search = $('#ps'), none = $('[data-exnone]'), more = $('[data-exmore]');
    var PAGE = 25, limit = PAGE;   // 25 cards, then Show more adds 25 at a time; a new filter or search starts at 25 again
    if (board !== 'bluepill' && board !== 'lpc1768' && board !== 'nucleo') board = '';
    function apply() {
      var words = ((search && search.value) || '').toLowerCase().split(/\s+/).filter(Boolean), shown = 0, match = 0;
      cards.forEach(function (c) {
        var ok = (!board || c.getAttribute('data-exboard') === board) && words.every(function (w) { return c.getAttribute('data-exq').indexOf(w) >= 0; });
        if (ok) match++;
        c.hidden = !ok || match > limit; if (!c.hidden) shown++;
      });
      if (none) none.hidden = match > 0;
      if (more) { more.hidden = match <= limit; more.textContent = 'Show more (' + (match - shown) + ' more)'; }
      all('[data-exf]').forEach(function (b) {
        var on = b.getAttribute('data-exf') === board;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.style.background = on ? 'var(--invbg)' : ''; b.style.color = on ? 'var(--invtx)' : '';
      });
    }
    all('[data-exf]').forEach(function (b) { b.addEventListener('click', function () { board = b.getAttribute('data-exf'); limit = PAGE; apply(); }); });
    if (more) more.addEventListener('click', function () { limit += PAGE; apply(); });
    if (search) search.addEventListener('input', function () {
      limit = PAGE; apply();
      var sec = $('#examples'); if (search.value && sec && sec.getBoundingClientRect().top > innerHeight) sec.scrollIntoView({ block: 'start' });
    });
    apply();
  }

  // ---------- the header menu (shown when the links do not fit on one line; see the measuring script under the header) ----------
  function menuOpen(h, open) {
    h.classList.toggle('pf-open', open);
    var b = h.querySelector('[data-pf-menu]'); if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-pf-menu]') : null;
    all('[data-pf-header].pf-open').forEach(function (h) { if (!h.contains(e.target) || (e.target.closest && e.target.closest('.pf-panel a'))) menuOpen(h, false); });
    if (b) { var h = b.closest('[data-pf-header]'); menuOpen(h, !h.classList.contains('pf-open')); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    all('[data-pf-header].pf-open').forEach(function (h) { menuOpen(h, false); var b = h.querySelector('[data-pf-menu]'); if (b) b.focus(); });
  });

  // ---------- clicks ----------
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-pf-toggle], [data-acc], [data-acc-all], .pf-tab, [data-markdone], [data-soon], a[href="#"]') : null;
    if (!t) return;
    if (t.hasAttribute('data-pf-toggle')) { setTheme(theme() === 'dark' ? 'light' : 'dark'); return; }
    if (t.hasAttribute('data-acc-all')) { var ids = accIds(), open = !ids.every(isOpen); ids.forEach(function (id) { setOpen(id, open); }); accLabel(); return; }
    if (t.hasAttribute('data-acc')) { var id = t.getAttribute('data-acc'); setOpen(id, !isOpen(id)); accLabel(); return; }
    if (t.classList.contains('pf-tab')) {
      cat = t.getAttribute('data-cat');
      all('.pf-tab').forEach(function (b) { b.setAttribute('aria-pressed', b === t ? 'true' : 'false'); });
      filterCourses(); return;
    }
    if (t.hasAttribute('data-markdone') && DATA && DATA.course) {
      var n = t.getAttribute('data-markdone'), on = t.getAttribute('aria-pressed') !== 'true';
      setDone(DATA.course.slug, n, on); applyProgress(false);
      toast(on ? 'Lesson ' + n + ' marked as done' : 'Lesson ' + n + ' is no longer done');
      return;
    }
    if (t.hasAttribute('data-soon')) { e.preventDefault(); toast(t.getAttribute('data-soon')); return; }
    if (t.getAttribute('href') === '#') { e.preventDefault(); toast('This part of the site is not ready yet.'); }
  });
  var si = $('[data-search-input]'); if (si) si.addEventListener('input', filterCourses);
  // progress made in another tab (the simulator) shows up here too
  window.addEventListener('storage', function (e) { if (e.key === 'pf-progress') applyProgress(false); if (e.key === 'pf-theme' && (e.newValue === 'light' || e.newValue === 'dark')) { document.documentElement.setAttribute('data-pf-theme', e.newValue); labelToggles(); } });
  window.addEventListener('pageshow', function () { applyProgress(false); });

  labelToggles();
  applyProgress(true);
  newProject();
  communityExamples();
  // lesson page: keep the current lesson in view in the side list
  var lsin = $('.lsin'), cur = lsin && $('[aria-current="page"]', lsin);
  if (lsin && cur && lsin.scrollHeight > lsin.clientHeight) lsin.scrollTop = Math.max(0, cur.offsetTop - lsin.clientHeight / 3);
  // lesson diagrams with an animation: Play / Pause / Replay (the full picture shows when nothing is playing)
  function dgLabel(f, t) { var b = f.querySelector('[data-dg="play"]'); if (b) b.textContent = t; }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.dg-btn'); if (!b) return;
    var f = b.closest('.dg'); if (!f) return;
    if (b.getAttribute('data-dg') === 'replay' || !f.classList.contains('dg-play')) {
      f.classList.remove('dg-play', 'dg-paused'); void f.offsetWidth; f.classList.add('dg-play'); dgLabel(f, 'Pause');
    } else if (f.classList.contains('dg-paused')) { f.classList.remove('dg-paused'); dgLabel(f, 'Pause'); }
    else { f.classList.add('dg-paused'); dgLabel(f, 'Play'); }
  });
  document.addEventListener('animationend', function (e) {
    var f = e.target.closest && e.target.closest('.dg'); if (!f || !e.target.classList.contains('dg-cover')) return;
    f.classList.remove('dg-play', 'dg-paused'); dgLabel(f, 'Play');
  });
  document.documentElement.classList.add('pf-ready');
})();
