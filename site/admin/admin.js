/* PinForge admin: one page app. Its data comes from /admin/api (server: admin/api.js); the server checks every right again.
   Text from the database is always put on the page as text (textContent), never as HTML. The one exception is the lesson preview,
   which is HTML made by the server's safe Markdown renderer (admin/md.js: every character of the writer's text is escaped). */
(function () {
  'use strict';
  var app = document.getElementById('app');
  var S = { user: null, store: '', dirty: false, pending: null, lastHash: location.hash };
  var CAN = { 'article.write': ['admin', 'editor', 'writer'], 'article.publish': ['admin', 'editor'], 'article.delete': ['admin'], 'course.edit': ['admin', 'editor'],
    'course.delete': ['admin'], 'project.review': ['admin', 'editor'], 'team.manage': ['admin'], settings: ['admin'], 'students.view': ['admin'], 'messages.view': ['admin'] };
  var can = function (a) { return !!S.user && (CAN[a] || []).indexOf(S.user.role) >= 0; };
  var SECTIONS = [
    { key: 'build', title: 'What you will build', hint: 'One line and a picture of the result', rows: 3 },
    { key: 'simple', title: 'In simple words', hint: 'The idea with no registers yet', rows: 5 },
    { key: 'how', title: 'How it works', hint: 'The back story: what happens inside the chip, with a diagram', rows: 9 },
    { key: 'registers', title: 'The registers, explained', hint: 'What each field does, the value we use and why (```bits pictures)', rows: 10 },
    { key: 'code', title: 'The code', hint: 'Built before publishing', rows: 14, code: true },
    { key: 'try', title: 'Try it', hint: 'An "Open in simulator" link and one change to make', rows: 4 },
    { key: 'mistakes', title: 'Mistakes the simulator catches', hint: 'Two or three', rows: 4 },
    { key: 'check', title: 'Check yourself', hint: 'Three questions', rows: 4 },
  ];
  var STATUS = { none: 'Not written', draft: 'Draft', review: 'In review', published: 'Published', hidden: 'Hidden' };
  var ROLE = { admin: 'Admin', editor: 'Editor', writer: 'Writer' };

  // ---------- small helpers ----------
  function h(tag, a) {
    var el = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    if (a) for (var k in a) {
      var v = a[k];
      if (v == null || v === false) continue;
      if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected' || k === 'readOnly') el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    add(el, kids);
    return el;
  }
  function add(el, kids) {
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) add(el, c);
      else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  function put(el) { el.replaceChildren(); return add(el, Array.prototype.slice.call(arguments, 1)); }   // replaceChildren, but arrays and nulls are fine
  var IC = {
    dash: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    art: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h5"/>',
    course: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21a2 2 0 0 1 2-2h13v2z"/>',
    proj: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.6.8 2.6 2.5 3 5.2"/>',
    ext: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    paste: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>',
    out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4M6 12h10"/>', up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  };
  function icon(n, size) {   // the icons are the constants above, never page data
    var s = document.createElement('span');
    s.innerHTML = '<svg aria-hidden="true" width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + IC[n] + '</svg>';
    return s.firstChild;
  }
  function btn(text, opts) {
    opts = opts || {};
    var b = h(opts.href ? 'a' : 'button', { class: 'ad-btn' + (opts.pri ? ' pri' : '') + (opts.bad ? ' bad' : '') + (opts.sm ? ' sm' : ''), href: opts.href, type: opts.href ? null : 'button', onclick: opts.on, disabled: opts.disabled, title: opts.title, target: opts.target, rel: opts.target ? 'noopener' : null },
      opts.icon ? icon(opts.icon, 16) : null, h('span', null, text));
    return b;
  }
  function chip(status, text) { return h('span', { class: 'ad-chip ' + status, text: text || STATUS[status] || status }); }
  function field(label, input, help) { return h('label', { class: 'ad-f' }, label, input, help ? h('span', { class: 'ad-small', text: help }) : null); }
  function when(iso) {
    if (!iso) return '';
    var d = new Date(iso), s = (Date.now() - d) / 1000;
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  var toastT;
  function toast(msg) { var t = document.getElementById('ad-toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 3800); }
  function grow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 1400) + 'px'; }
  function api(method, path, body) {
    return fetch('/admin/api' + path, { method: method, credentials: 'same-origin', headers: { 'X-PF-Admin': '1', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return { ok: false, error: 'The server sent a bad answer (' + r.status + ').' }; }).then(function (j) {
          if (r.status === 401 && path !== '/login' && path !== '/session') { S.user = null; S.dirty = false; showSignIn('You were signed out. Please sign in again.'); throw new Error('signed out'); }
          if (!j.ok) { var e = new Error(j.error || 'Something went wrong.'); e.status = r.status; e.data = j; throw e; }
          return j;
        });
      }, function () { throw new Error('Cannot reach the server. Check your internet and try again.'); });
  }
  function fail(e) { if (e && e.message !== 'signed out') toast(e.message); }
  function setTheme(t) { document.documentElement.setAttribute('data-pf-theme', t); try { localStorage.setItem('pf-theme', t); } catch (e) {} }
  function theme() { return document.documentElement.getAttribute('data-pf-theme') === 'dark' ? 'dark' : 'light'; }
  function dialog(title, body, actions) {
    var close = function () { d.remove(); document.removeEventListener('keydown', esc); };
    var esc = function (e) { if (e.key === 'Escape') close(); };
    var d = h('div', { class: 'ad-dlg', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onclick: function (e) { if (e.target === d) close(); } },
      h('div', null, h('div', { class: 'bar' }, h('h2', { text: title }), h('div', { class: 'ad-acts' }, actions || null, btn('Close', { on: function () { close(); } }))), body));
    document.body.appendChild(d); document.addEventListener('keydown', esc);
    var f = d.querySelector('button'); if (f) f.focus();
    return close;
  }

  // ---------- the frame: side bar and page ----------
  var NAV = [['#/', 'Dashboard', 'dash'], ['#/articles', 'Articles', 'art'], ['#/courses', 'Courses', 'course'], ['#/projects', 'Community projects', 'proj'], ['#/students', 'Students', 'team', 'students.view'], ['#/messages', 'Messages', 'mail', 'messages.view'], ['#/team', 'Team and roles', 'team']];
  function initials(u) { var n = (u.name || u.email).trim().split(/[\s@._-]+/).filter(Boolean); return ((n[0] || '?')[0] + (n[1] ? n[1][0] : '')).toUpperCase(); }
  function shell(active, kids) {
    var nav = h('nav', { class: 'ad-nav', 'aria-label': 'Admin sections' },
      h('a', { class: 'ad-brand', href: '#/' }, h('span', { class: 'ad-logo' }, icon('chip', 22)), h('span', null, h('b', { text: 'PinForge' }), h('small', { text: 'Admin' }))),
      h('div', { class: 'ad-links' }, NAV.filter(function (n) { return !n[3] || can(n[3]); }).map(function (n) { return h('a', { href: n[0], 'aria-current': n[0] === active ? 'page' : null }, icon(n[2]), h('span', { text: n[1] })); })),
      h('div', { class: 'ad-me' },
        h('a', { class: 'who', href: '#/me', title: 'My account' }, h('span', { class: 'ad-av', text: initials(S.user) }), h('span', null, h('b', { text: S.user.name || S.user.email }), h('small', { text: ROLE[S.user.role] }))),
        h('div', { class: 'row' },
          h('a', { href: '/', target: '_blank', rel: 'noopener' }, icon('ext', 15), 'View website'),
          h('button', { type: 'button', onclick: function () { setTheme(theme() === 'dark' ? 'light' : 'dark'); route(); } }, icon(theme() === 'dark' ? 'sun' : 'moon', 15), theme() === 'dark' ? 'Light' : 'Dark'),
          h('button', { type: 'button', onclick: signOut }, icon('out', 15), 'Sign out'))));
    var main = h('main', { class: 'ad-main', id: 'main' });
    if (S.store === 'file') main.appendChild(h('div', { class: 'ad-note warn', role: 'note' }, h('span', null, h('b', { text: 'Test mode: ' }), 'changes are kept in a temporary file and are lost when the server restarts or redeploys. Add DATABASE_URL (your Neon database) on Render to keep them.')));
    add(main, kids);
    app.replaceChildren(h('div', { class: 'ad-shell' }, nav, main));
    window.scrollTo(0, 0);
  }
  function top(title, sub, actions) { return h('div', { class: 'ad-top' }, h('div', null, h('h1', { text: title }), sub ? h('p', { text: sub }) : null), actions ? h('div', { class: 'ad-acts' }, actions) : null); }
  function loading() { return h('p', { class: 'ad-muted', text: 'Loading…' }); }
  function signOut() {
    if (S.dirty && !confirm('You have changes that are not saved. Sign out anyway?')) return;
    api('POST', '/logout').then(function () { S.user = null; S.dirty = false; location.hash = '#/'; showSignIn('You are signed out.'); }, fail);
  }

  // ---------- sign in, first password, invite ----------
  function authPage(title, sub, fields, submitText, onsubmit, foot) {
    var err = h('p', { class: 'ad-err', role: 'alert' }), go = h('button', { class: 'ad-btn pri', type: 'submit' }, submitText);
    var form = h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault(); err.textContent = ''; go.disabled = true;
      Promise.resolve(onsubmit(err)).catch(function (x) { if (x) err.textContent = x.message; }).then(function () { go.disabled = false; });
    } },
      h('div', { style: 'display: flex; align-items: center; gap: 10px' }, h('span', { class: 'ad-logo', style: 'background: var(--v0e6b4f); color: var(--vffffff)' }, icon('chip', 22)), h('b', { style: 'font-family: Archivo, sans-serif; font-size: 19px', text: 'PinForge admin' })),
      h('h1', { text: title }), sub ? h('p', { class: 'ad-muted', style: 'margin: 0', text: sub }) : null, fields, err, go, foot || null);
    app.replaceChildren(h('div', { class: 'ad-auth' }, form));
    var f = form.querySelector('input'); if (f) f.focus();
  }
  function showSignIn(msg) {
    var em = h('input', { class: 'ad-in', type: 'email', autocomplete: 'username', required: true }), pw = h('input', { class: 'ad-in', type: 'password', autocomplete: 'current-password', required: true });
    var keep = h('input', { type: 'checkbox' });
    authPage('Sign in', msg || 'For the PinForge team only.', [field('Email', em), field('Password', pw), h('label', { class: 'ad-check' }, keep, 'Keep me signed in on this device for 30 days')], 'Sign in', function () {
      return api('POST', '/login', { email: em.value, password: pw.value, keep: keep.checked }).then(function (j) { S.user = j.user; start(); });
    }, h('p', { class: 'ad-small', style: 'margin: 0', text: 'Forgot your password? Ask your admin. The site owner can reset it with ADMIN_PASSWORD on Render.' }));
  }
  function passwordFields() {
    var p1 = h('input', { class: 'ad-in', type: 'password', autocomplete: 'new-password', minlength: 10 }), p2 = h('input', { class: 'ad-in', type: 'password', autocomplete: 'new-password' });
    return { p1: p1, p2: p2, els: [field('Choose a password', p1, 'At least 10 characters. A short sentence is easy to remember.'), field('Type it again', p2)],
      check: function () { if (p1.value !== p2.value) throw new Error('The two passwords are not the same.'); return p1.value; } };
  }
  function showSetup(token) {
    var nm = h('input', { class: 'ad-in', autocomplete: 'name' }), P = passwordFields();
    authPage('Set up the admin', 'Choose the password for the site owner\'s account. This link works once.', [field('Your name', nm)].concat(P.els), 'Save and sign in', function () {
      var pw = P.check();
      return api('POST', '/setup', { token: token, name: nm.value, password: pw }).then(function (j) { S.user = j.user; history.replaceState(null, '', '/admin/#/'); start(); });
    });
  }
  function showInvite(token) {
    app.replaceChildren(h('div', { class: 'ad-auth' }, loading()));
    api('GET', '/invite/' + token).then(function (inv) {
      var nm = h('input', { class: 'ad-in', autocomplete: 'name' }), P = passwordFields();
      authPage('Join the PinForge team', 'You were invited as ' + (ROLE[inv.role] || inv.role).toLowerCase() + ' with ' + inv.email + '.', [field('Your name', nm)].concat(P.els), 'Join and sign in', function () {
        var pw = P.check();
        return api('POST', '/invite/' + token, { name: nm.value, password: pw }).then(function (j) { S.user = j.user; history.replaceState(null, '', '/admin/#/'); start(); });
      });
    }, function (e) { authPage('This invite link does not work', e.message, [], 'Go to sign in', function () { history.replaceState(null, '', '/admin/#/'); showSignIn(); }); });
  }

  // ---------- dashboard ----------
  function pageDashboard() {
    shell('#/', [loading()]);
    api('GET', '/dashboard').then(function (d) {
      var pct = d.lessons.planned ? Math.round(100 * d.lessons.published / d.lessons.planned) : 0;
      var kpi = function (l, v, s, extra) { return h('div', { class: 'ad-card ad-kpi' }, h('div', { class: 'l', text: l }), h('div', { class: 'v' }, v), extra || null, h('div', { class: 's', text: s })); };
      var plan = h('div', { class: 'ad-tw' }, h('table', { class: 'ad-t' },
        h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Batch' }), h('th', { scope: 'col', text: 'Lessons' }), h('th', { scope: 'col', class: 'num', text: 'Planned' }), h('th', { scope: 'col', class: 'num', text: 'Written' }), h('th', { scope: 'col', class: 'num', text: 'Published' }), h('th', { scope: 'col', text: 'Status' }))),
        h('tbody', null, d.plan.map(function (b, i) {
          var st = b.published === b.planned ? chip('published', 'Done') : b.written ? chip('review', 'In progress') : (i === 0 || d.plan[i - 1].written === d.plan[i - 1].planned) ? chip('blue', 'Next up') : chip('none', 'Not started');
          return h('tr', null, h('th', { scope: 'row', text: b.n }), h('td', { text: b.label }), h('td', { class: 'num', text: b.planned }), h('td', { class: 'num', text: b.written }), h('td', { class: 'num', text: b.published }), h('td', null, st));
        }))));
      var att = [];
      if (d.review) att.push(h('div', null, h('b', { text: d.review + ' lesson' + (d.review > 1 ? 's' : '') + ' waiting for review' }), h('div', { class: 'ad-list', style: 'gap: 4px; margin-top: 4px' }, d.reviewList.map(function (r) { return h('a', { href: '#/edit/' + r.id, text: r.n + ' ' + r.title }); }))));
      if (d.drafts) att.push(h('div', null, h('b', { text: d.drafts + ' draft' + (d.drafts > 1 ? 's' : '') + ' in progress' }), h('span', { class: 'ad-muted', text: 'Writers send them for review when they are ready.' })));
      if (d.siteError) att.push(h('div', { class: 'ad-note bad' }, 'The website could not be updated: ' + d.siteError));
      if (d.team < 2 && can('team.manage')) att.push(h('div', null, h('b', { text: 'Invite your writers' }), h('span', { class: 'ad-muted' }, 'You are the only one on the team so far. ', h('a', { href: '#/team', text: 'Invite someone' }))));
      if (!att.length) att.push(h('p', { class: 'ad-muted', style: 'margin: 0', text: 'Nothing is waiting for you.' }));
      shell('#/', [
        top('Dashboard', 'What is waiting for you, and how the courses are coming along.', [btn('Paste an article', { pri: true, icon: 'paste', href: '#/paste' }), btn('Articles', { href: '#/articles' })]),
        h('div', { class: 'ad-grid' },
          kpi('Lessons published', [String(d.lessons.published), h('span', { style: 'font-size: 17px; font-weight: 500; color: var(--v4b5b55)', text: ' of ' + d.lessons.planned })], 'LPC1768 course', h('div', { class: 'ad-bar', role: 'img', 'aria-label': pct + ' percent published' }, h('i', { style: 'width: ' + pct + '%' }))),
          kpi('Waiting for review', String(d.review), d.drafts + ' draft' + (d.drafts === 1 ? '' : 's') + ' in progress'),
          kpi('Courses', String(d.courses), 'On the Courses page'),
          kpi('Community projects', String(d.projects), d.hiddenProjects ? d.hiddenProjects + ' hidden' : 'All shown')),
        h('div', { class: 'ad-cols' },
          h('section', { class: 'wide' }, h('div', { class: 'ad-top' }, h('h2', { style: 'margin: 0; font-size: 18px', text: 'Writing plan: LPC1768 course' }), h('a', { href: '#/articles?course=lpc1768', style: 'font-weight: 600; font-size: 14px', text: 'All its lessons' })), plan,
            h('p', { class: 'ad-small', style: 'margin: 0', text: 'Batch 1 is free for everyone, so it goes first. Batch 2 gives every peripheral one complete lesson early.' })),
          h('aside', { class: 'side' },
            h('div', { class: 'ad-card' }, h('h2', { text: 'Needs your attention' }), h('div', { class: 'ad-list' }, att)),
            h('div', { class: 'ad-card' }, h('h2', { text: 'Recent changes' }), d.recent.length ? h('div', { class: 'ad-list' }, d.recent.map(function (a) { return h('div', null, h('b', { text: cap(a.action) + (a.target ? ': ' + a.target : '') }), h('span', { class: 'ad-small', text: a.by + ' · ' + when(a.at) })); })) : h('p', { class: 'ad-muted', style: 'margin: 0', text: 'No changes yet.' }),
              can('team.manage') ? h('a', { href: '#/activity', style: 'font-size: 14px; font-weight: 600', text: 'All activity' }) : null)))
      ]);
    }, function (e) { fail(e); shell('#/', [top('Dashboard'), h('p', { class: 'ad-err', text: e.message })]); });
  }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

  // ---------- articles ----------
  var listState = { status: '', q: '' };
  function pageArticles(params) {
    var slug = params.get('course') || 'lpc1768';
    shell('#/articles', [loading()]);
    api('GET', '/articles?course=' + encodeURIComponent(slug)).then(function (d) {
      var body = h('tbody'), count = h('span', { class: 'ad-muted' });
      var draw = function () {
        body.replaceChildren(); var lastMod = null, shown = 0, q = listState.q.toLowerCase();
        d.rows.forEach(function (r) {
          if (listState.status && r.status !== listState.status) return;
          if (q && (r.n + ' ' + r.title + ' ' + r.moduleTitle).toLowerCase().indexOf(q) < 0) return;
          if (r.module !== lastMod) { lastMod = r.module; body.appendChild(h('tr', { class: 'mod' }, h('th', { colspan: 6, scope: 'colgroup' }, 'Module ' + r.module + ': ' + r.moduleTitle, r.free ? ' · free' : ''))); }
          shown++;
          body.appendChild(h('tr', null, h('td', { class: 'mono', text: r.n }), h('td', null, h('a', { href: '#/edit/' + r.id, text: r.title }), r.type === 'lab' ? h('span', { class: 'ad-small', text: ' · lab' }) : null),
            h('td', null, chip(r.status)), h('td', { class: 'num', text: r.status === 'none' ? '' : r.filled + ' of 8' }), h('td', { text: r.writer }), h('td', { class: 'ad-small', text: when(r.updated) })));
        });
        count.textContent = shown + ' of ' + d.rows.length + ' lessons';
        if (!shown) body.appendChild(h('tr', null, h('td', { colspan: 6, class: 'ad-muted', text: 'No lesson matches.' })));
      };
      var sel = h('select', { class: 'ad-sel', style: 'width: auto', 'aria-label': 'Course', onchange: function () { location.hash = '#/articles?course=' + encodeURIComponent(this.value); } },
        d.courses.map(function (c) { return h('option', { value: c.slug, selected: c.slug === slug, text: c.title }); }));
      var st = h('select', { class: 'ad-sel', style: 'width: auto', 'aria-label': 'Status', onchange: function () { listState.status = this.value; draw(); } },
        h('option', { value: '', text: 'Every status' }), ['none', 'draft', 'review', 'published', 'hidden'].map(function (s) { return h('option', { value: s, selected: listState.status === s, text: STATUS[s] }); }));
      var qi = h('input', { class: 'ad-in', type: 'search', placeholder: 'Search lessons', value: listState.q, style: 'flex: 1 1 200px; width: auto', 'aria-label': 'Search lessons', oninput: function () { listState.q = this.value; draw(); } });
      var counts = {}; d.rows.forEach(function (r) { counts[r.status] = (counts[r.status] || 0) + 1; });
      var pubReady = can('article.publish') ? btn('Publish everything ready', { on: function () {
        if (!confirm('Publish every lesson of this course that is in review and passes the checks?')) return;
        api('POST', '/publish-ready', { course: slug }).then(function (j) {
          toast(j.published + ' lesson' + (j.published === 1 ? '' : 's') + ' published' + (j.held.length ? ', ' + j.held.length + ' held back (open them to see why)' : '') + '.'); pageArticles(params);
        }, fail);
      } }) : null;
      shell('#/articles', [
        top('Articles', 'Every lesson of a course. Open one to write or edit it.', [btn('Paste a whole article', { pri: true, icon: 'paste', href: '#/paste?course=' + encodeURIComponent(slug) }), pubReady]),
        h('div', { class: 'ad-acts' }, sel, st, qi),
        h('div', { class: 'ad-acts', style: 'gap: 8px' }, ['published', 'review', 'draft', 'none'].map(function (s) { return chip(s, STATUS[s] + ': ' + (counts[s] || 0)); }), count),
        d.rows.length ? h('div', { class: 'ad-tw' }, h('table', { class: 'ad-t' }, h('thead', null, h('tr', null, ['No.', 'Lesson', 'Status', 'Sections', 'Writer', 'Changed'].map(function (t, i) { return h('th', { scope: 'col', class: i === 3 ? 'num' : null, text: t }); }))), body))
          : h('div', { class: 'ad-card' }, h('p', { class: 'ad-muted', style: 'margin: 0', text: 'This course has no lessons yet. Add modules and lessons in Courses.' }), btn('Open the course builder', { href: '#/course/' + slug }))
      ]);
      draw();
    }, function (e) { fail(e); shell('#/articles', [top('Articles'), h('p', { class: 'ad-err', text: e.message })]); });
  }

  // ---------- paste a whole article and sort it ----------
  function pagePaste(params, id) {
    var slug = params.get('course') || 'lpc1768';
    shell('#/articles', [loading()]);
    api('GET', '/articles?course=' + encodeURIComponent(slug)).then(function (d) {
      var mods = {}; d.rows.forEach(function (r) { (mods[r.module] = mods[r.module] || { t: r.moduleTitle, rows: [] }).rows.push(r); });
      var first = d.rows.filter(function (r) { return r.status === 'none'; })[0];
      var les = h('select', { class: 'ad-sel', 'aria-label': 'Lesson' }, Object.keys(mods).map(function (m) {
        return h('optgroup', { label: 'Module ' + m + ': ' + mods[m].t }, mods[m].rows.map(function (r) { return h('option', { value: r.id, selected: id ? r.id === id : first && r.id === first.id, text: r.n + ' ' + r.title + (r.status !== 'none' ? ' (' + STATUS[r.status].toLowerCase() + ')' : '') }); }));
      }));
      var ta = h('textarea', { class: 'ad-ta', rows: 18, placeholder: 'Paste the whole lesson here, with its eight headings:\n\n## What you will build\n## In simple words\n## How it works\n## The registers, explained\n## The code\n## Try it\n## Mistakes the simulator catches\n## Check yourself', 'aria-label': 'The whole article' });
      var out = h('div', { style: 'display: flex; flex-direction: column; gap: 14px' });
      var sort = function () {
        if (!ta.value.trim()) { toast('Paste the article first.'); return; }
        api('POST', '/sort', { text: ta.value }).then(function (r) {
          var n = r.found.length;
          var cards = SECTIONS.map(function (s, i) {
            var txt = r.sections[s.key];
            return h('div', { class: 'ad-card ad-sec' + (txt ? '' : ' empty') }, h('div', { class: 'hd' }, h('h2', null, h('span', { class: 'n', text: i + 1 }), s.title), txt ? h('span', { class: 'ad-ok' }, icon('check', 16), 'Found') : h('span', { class: 'ad-no', text: 'Not found' })),
              txt ? h('pre', { class: 'ad-build', style: 'max-height: 150px', text: txt.length > 600 ? txt.slice(0, 600) + '…' : txt }) : h('p', { class: 'ad-small', style: 'margin: 0', text: 'No heading "' + s.title + '" was found. You can write it in the editor.' }));
          });
          var loose = r.notSorted.length ? h('div', { class: 'ad-card' }, h('h2', { text: 'Not sorted' }), h('p', { class: 'ad-small', style: 'margin: 0', text: 'This text came before the first heading. Copy it into the right section in the editor.' }), h('pre', { class: 'ad-build', text: r.notSorted.join('\n\n') })) : null;
          put(out, 
            h('div', { class: 'ad-note' + (n === 8 ? '' : ' warn') }, icon(n === 8 ? 'check' : 'x', 18), h('span', null, 'Found ' + n + ' of 8 sections' + (r.title ? ' in "' + r.title + '"' : '') + '. ' + (n === 8 ? 'Open it in the editor, check it, then save.' : 'The missing ones stay empty; you can fill them in the editor.'))),
            h('div', { class: 'ad-acts' }, btn('Open in the editor', { pri: true, on: function () {
              var row = d.rows.filter(function (x) { return x.id === les.value; })[0];
              if (row && row.status !== 'none' && !confirm('Lesson ' + row.n + ' already has text. The pasted text will replace it in the editor (nothing is saved until you press Save). Go on?')) return;
              S.pending = { id: les.value, sections: r.sections, found: r.found.length, notSorted: r.notSorted }; location.hash = '#/edit/' + les.value;
            } })), cards, loose);
          out.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, fail);
      };
      shell('#/articles', [
        h('div', { class: 'ad-crumb' }, h('a', { href: '#/articles?course=' + slug, text: 'Articles' }), ' / Paste a whole article'),
        top('Paste a whole article', 'Paste the lesson once. Its eight parts are found by their headings and put in the right boxes.'),
        h('div', { class: 'ad-cols' },
          h('div', { class: 'wide' }, h('div', { class: 'ad-card' }, field('Which lesson is it?', les), field('The article', ta), h('div', { class: 'ad-acts' }, btn('Sort into the eight sections', { pri: true, on: sort })))),
          h('aside', { class: 'side' }, h('div', { class: 'ad-card ad-help' }, h('h2', { text: 'How the sorting works' }),
            h('p', { style: 'margin: 0' }, 'Each part starts with its heading on its own line, like ', h('code', { text: '## How it works' }), '. Numbers ("3. How it works"), bold ("**How it works**") and "##" all work. Spelling and capitals do not matter.'),
            h('p', { style: 'margin: 0' }, 'Code between ', h('code', { text: '```' }), ' lines is never mistaken for a heading. If "The code" is missing, the first code block found before the first heading is used.'),
            h('p', { style: 'margin: 0', text: 'A "# Lesson title" line at the very top is ignored: the title comes from the course.' })))),
        out
      ]);
      ta.focus();
    }, function (e) { fail(e); shell('#/articles', [top('Paste a whole article'), h('p', { class: 'ad-err', text: e.message })]); });
  }

  // ---------- the editor ----------
  function pageEditor(id) {
    shell('#/articles', [loading()]);
    api('GET', '/articles/' + encodeURIComponent(id)).then(function (d) { editor(id, d); }, function (e) { fail(e); shell('#/articles', [top('Lesson'), h('p', { class: 'ad-err', text: e.message })]); });
  }
  function editor(id, d) {
    var L = d.lesson, A = d.article || null, P = S.pending && S.pending.id === id ? S.pending : null; S.pending = null;
    var M = { sections: {}, circuit: A ? A.circuit || '' : '', baud: A ? A.baud || 0 : 0, video: A ? A.video || '' : '', seoTitle: A ? A.seoTitle || '' : '', description: A ? A.description || '' : '', ranOk: A ? !!A.ranOk : false, base: A ? A.updated : '' };
    SECTIONS.forEach(function (s) { M.sections[s.key] = P ? P.sections[s.key] || '' : A ? (A.sections || {})[s.key] || '' : ''; });
    var codeAtBuild = A && A.codeOk ? codeOf(A.sections) : null;
    S.dirty = !!P;
    var mark = function () { S.dirty = true; saveBtn.disabled = false; saveBtn.lastChild.textContent = 'Save'; drawSide(); };
    var saveBtn = btn(P ? 'Save' : 'Saved', { pri: false, on: function () { save().catch(fail); }, disabled: !P });
    var status = function () { return A ? A.status : 'none'; };

    function codeOf(sec) { var m = String((sec || {}).code || '').match(/```\s*(?:c|h)?\s*\n([\s\S]*?)```/); return m ? m[1] : ''; }
    function save() {
      return api('PUT', '/articles/' + encodeURIComponent(id), { sections: M.sections, circuit: M.circuit, baud: M.baud, video: M.video, seoTitle: M.seoTitle, description: M.description, ranOk: M.ranOk, baseUpdated: M.base })
        .then(function (j) { A = j.article; M.base = A.updated; M.ranOk = !!A.ranOk; S.dirty = false; saveBtn.disabled = true; saveBtn.lastChild.textContent = 'Saved'; codeAtBuild = A.codeOk ? codeOf(A.sections) : null; d.problems = j.problems; drawSide(); toast('Saved.'); return j; });
    }
    function saveFirst() { return S.dirty || !A ? save() : Promise.resolve(); }
    function setStatus(to, note) {
      return saveFirst().then(function () { return api('POST', '/articles/' + encodeURIComponent(id) + '/status', { status: to, note: note }); })
        .then(function (j) { A = j.article; M.base = A.updated; toast({ review: 'Sent for review.', published: 'Published. The website updates in a few seconds.', hidden: 'Hidden from the website.', draft: 'Back to draft.' }[to]); drawSide(); drawTop(); }, fail);
    }
    function problems() {
      var out = [], filled = SECTIONS.filter(function (s) { return M.sections[s.key].trim(); }).length, code = codeOf(M.sections);
      if (filled < 8) out.push('Only ' + filled + ' of 8 sections are filled in.');
      if (code && !(A && A.codeOk && A.codeOk.ok && codeAtBuild === code)) out.push('The code has not been built successfully yet.');
      if (code && !M.ranOk) out.push('Tick "Code built and run in PinForge" after running it in the simulator.');
      return out;
    }

    // the eight sections
    var buildOut = h('div', { style: 'display: flex; flex-direction: column; gap: 8px' });
    function drawBuild() {
      buildOut.replaceChildren();
      var c = A && A.codeOk, code = codeOf(M.sections);
      if (!code) { buildOut.appendChild(h('span', { class: 'ad-small', text: 'Put the program between a ```c line and a ``` line. That block is what gets built.' })); return; }
      if (c && codeAtBuild === code) buildOut.appendChild(c.ok ? h('span', { class: 'ad-ok' }, icon('check', 16), 'Built with no errors (' + c.size + ' bytes) · ' + when(c.at)) : h('span', { class: 'ad-no' }, icon('x', 16), 'The build failed'));
      else if (c) buildOut.appendChild(h('span', { class: 'ad-small', text: 'The code changed since the last build. Build it again.' }));
      if (c && c.log && codeAtBuild === code) buildOut.appendChild(h('pre', { class: 'ad-build', text: c.log }));
    }
    var bBtn = btn('Build the code', { pri: true, on: function () {
      bBtn.disabled = true; bBtn.lastChild.textContent = 'Building…';
      saveFirst().then(function () { return api('POST', '/articles/' + encodeURIComponent(id) + '/build'); }).then(function (j) {
        A.codeOk = j.build; codeAtBuild = codeOf(M.sections); drawBuild(); drawSide(); toast(j.build.ok ? 'Built with no errors.' : 'The build failed: see the messages under the code.');
      }, fail).then(function () { bBtn.disabled = false; bBtn.lastChild.textContent = 'Build the code'; });
    } });
    var secs = SECTIONS.map(function (s, i) {
      var ta = h('textarea', { class: 'ad-ta' + (s.code ? ' code' : ''), rows: s.rows, 'aria-label': s.title, spellcheck: s.code ? 'false' : 'true', value: M.sections[s.key],
        oninput: function () { M.sections[s.key] = this.value; grow(this); mark(); if (s.code) drawBuild(); },
        onkeydown: function (e) { if (s.code && e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); var a = this.selectionStart; this.setRangeText('    ', a, this.selectionEnd, 'end'); M.sections[s.key] = this.value; mark(); } } });
      setTimeout(function () { grow(ta); }, 0);
      return h('section', { class: 'ad-card ad-sec', id: 'sec-' + s.key }, h('div', { class: 'hd' }, h('h2', null, h('span', { class: 'n', text: i + 1 }), s.title), h('span', { class: 'hint', text: s.hint })), ta,
        s.code ? h('div', { style: 'display: flex; flex-direction: column; gap: 10px' }, h('div', { class: 'ad-acts' }, bBtn, h('span', { class: 'ad-small', text: 'Uses the same compiler as the simulator (' + (L.course.indexOf('stm32') === 0 ? 'Blue Pill' : 'LPC1768') + ').' })), buildOut) : null);
    });
    drawBuild();

    // the side cards
    var side = h('aside', { class: 'side' }), topBox = h('div');
    function drawSide() {
      var st = status(), pr = problems(), code = codeOf(M.sections), built = A && A.codeOk && A.codeOk.ok && codeAtBuild === code;
      var ran = h('input', { type: 'checkbox', checked: M.ranOk, disabled: !code || !built, onchange: function () { M.ranOk = this.checked; mark(); } });
      var acts = [];
      if (st === 'none' || st === 'draft') acts.push(btn('Send for review', { pri: !can('article.publish'), on: function () { setStatus('review'); } }));
      if (can('article.publish') && st !== 'published') acts.push(btn(st === 'hidden' ? 'Publish again' : 'Publish', { pri: true, disabled: pr.length > 0, title: pr.join(' '), on: function () { setStatus('published'); } }));
      if (st === 'review' && can('article.publish')) acts.push(btn('Send back to writer', { on: function () { var n = prompt('What should the writer change? (optional)'); if (n !== null) setStatus('draft', n); } }));
      if (st === 'review' && !can('article.publish')) acts.push(btn('Back to draft', { on: function () { setStatus('draft'); } }));
      if (st === 'published' && can('article.publish')) acts.push(btn('Hide from the website', { on: function () { if (confirm('Hide this lesson? Its page will say the lesson is being written.')) setStatus('hidden'); } }));
      if (st === 'published' && can('article.publish')) acts.push(btn('Back to draft', { on: function () { if (confirm('Take this lesson off the website and make it a draft again?')) setStatus('draft'); } }));
      var versions = h('button', { class: 'ad-link', type: 'button', text: 'See history', onclick: showVersions });
      put(side, 
        h('div', { class: 'ad-card' }, h('div', { class: 'ad-top', style: 'align-items: center' }, h('h2', { text: 'Publish' }), chip(st)),
          h('div', { class: 'ad-small', style: 'line-height: 1.6' }, 'Writer: ' + (A ? A.writer || '–' : S.user.name || S.user.email), h('br'), 'Reviewer: ' + (A && A.reviewer ? A.reviewer : '–')),
          A && A.note && st === 'draft' ? h('div', { class: 'ad-note warn' }, 'Note from the reviewer: ' + A.note) : null,
          h('label', { class: 'ad-check' }, h('input', { type: 'checkbox', checked: SECTIONS.every(function (s) { return M.sections[s.key].trim(); }), disabled: true }), 'All eight sections filled in'),
          code ? h('label', { class: 'ad-check' }, h('input', { type: 'checkbox', checked: !!built, disabled: true }), 'Code built with no errors') : null,
          code ? h('label', { class: 'ad-check' }, ran, 'Code built and run in PinForge') : null,
          code && built ? h('span', { class: 'ad-small', text: 'Open the lesson\'s "Try it" link, press Run, and see it work before ticking this.' }) : null,
          pr.length && can('article.publish') && st !== 'published' ? h('div', { class: 'ad-small', text: 'Before publishing: ' + pr.join(' ') }) : null,
          h('div', { class: 'ad-acts' }, acts),
          can('article.delete') && A ? h('button', { class: 'ad-link', type: 'button', style: 'align-self: flex-start; color: var(--vb42318)', text: 'Delete this lesson\'s text', onclick: function () {
            if (!confirm('Delete the text of lesson ' + L.n + '? Saved versions are kept, so it can be brought back from its history.')) return;
            api('DELETE', '/articles/' + encodeURIComponent(id)).then(function () { S.dirty = false; toast('Deleted.'); pageEditor(id); }, fail);
          } }) : null),
        h('div', { class: 'ad-card' }, h('h2', { text: 'Lesson details' }),
          h('div', { class: 'ad-small', style: 'line-height: 1.7' }, L.courseTitle, h('br'), 'Module ' + L.module + ': ' + L.moduleTitle, h('br'), 'Lesson ' + L.n + ' · ' + (L.type === 'lab' ? 'lab' : 'lesson') + ' · ' + L.minutes + ' min' + (L.free ? ' · free' : '')),
          st === 'published' ? h('a', { href: L.url, target: '_blank', rel: 'noopener', style: 'font-weight: 600; font-size: 14px' }, 'Open the live page ', icon('ext', 14)) : null,
          h('span', { class: 'ad-small', text: 'Change the title, number or module in Courses.' })),
        h('div', { class: 'ad-card' }, h('h2', { text: 'Open in simulator' }),
          field('Circuit', h('input', { class: 'ad-in mono', value: M.circuit, placeholder: 'led P1.18 red; btn P1.22', oninput: function () { M.circuit = this.value; mark(); } }),
            'Parts and their pins, split by ";": led, bar (bar P2.0 8), seg7, btn, btnup, pot, kp (kp P2.0 P2.4). Each LED gets a 330 ohm resistor.'),
          field('Terminal speed', h('select', { class: 'ad-sel', onchange: function () { M.baud = +this.value; mark(); } }, [0, 9600, 19200, 38400, 57600, 115200].map(function (b) { return h('option', { value: b, selected: M.baud === b, text: b ? b + ' baud' : 'Board default' }); }))),
          h('a', { class: 'ad-btn', href: '/simulator/?lesson=' + encodeURIComponent(id) + '&draft=1', target: '_blank', rel: 'noopener', onclick: function (e) { if (S.dirty) { e.preventDefault(); toast('Save first: the simulator opens the saved lesson.'); } } }, icon('ext', 16), h('span', { text: 'Open this lesson in the simulator' })),
          h('span', { class: 'ad-small' }, 'In the lesson, link to it with ', h('code', { class: 'mono', text: '[Open in simulator](/simulator/?lesson=' + id + ')' }), '.')),
        h('div', { class: 'ad-card' }, h('h2', { text: 'Video' }),
          field('Video to show', h('input', { class: 'ad-in', type: 'text', list: 'ad-pfv', value: M.video, placeholder: (d.videos || []).length ? 'Pick a protected video, or paste a YouTube link' : 'https://youtu.be/…', oninput: function () { M.video = this.value.trim(); mark(); } }),
            (d.videos || []).length ? 'Protected videos play at the top of the lesson, only for signed-in students, and cannot be downloaded. Yours: ' + d.videos.map(function (v) { return v.id + ' (' + v.title + ', ' + Math.floor(v.secs / 60) + ':' + ('0' + v.secs % 60).slice(-2) + ')'; }).join(', ') + '. A YouTube link also plays in the page.' : 'Add it when the video is recorded. YouTube links play inside the lesson page.'),
          h('datalist', { id: 'ad-pfv' }, (d.videos || []).map(function (v) { return h('option', { value: v.id, label: v.title }); }))),
        h('div', { class: 'ad-card' }, h('h2', { text: 'Search results' }),
          field('Page title', h('input', { class: 'ad-in', value: M.seoTitle, maxlength: 120, placeholder: L.title, oninput: function () { M.seoTitle = this.value; mark(); } })),
          field('Short description', h('textarea', { class: 'ad-ta', rows: 3, value: M.description, maxlength: 300, placeholder: 'One or two sentences shown under the title in Google.', oninput: function () { M.description = this.value; mark(); } }))),
        h('div', { class: 'ad-card' }, h('div', { class: 'ad-top', style: 'align-items: center' }, h('h2', { text: 'Versions' }), versions), h('span', { class: 'ad-small', text: 'Every save keeps a copy. Open one to bring it back.' })),
        h('details', { class: 'ad-card ad-help' }, h('summary', { text: 'How to write a lesson' }), helpBody()));
    }
    function drawTop() {
      topBox.replaceChildren(top(L.n + ' ' + L.title, 'Every lesson has the same eight sections. The video is recorded from them later.', [
        btn('Paste whole article', { icon: 'paste', href: '#/paste/' + id + '?course=' + encodeURIComponent(L.course) }), btn('Preview', { on: preview }), saveBtn]));
    }
    function preview() {
      api('POST', '/preview', { sections: M.sections }).then(function (j) {
        var art = h('article', { class: 'md' }); art.innerHTML = j.html || '<p>Nothing written yet.</p>';   // safe HTML from the server's renderer
        dialog('Preview: ' + L.n + ' ' + L.title, art);
      }, fail);
    }
    function showVersions() {
      api('GET', '/articles/' + encodeURIComponent(id) + '/versions').then(function (j) {
        var close;
        var list = j.versions.length ? h('div', { class: 'ad-tw' }, h('table', { class: 'ad-t' }, h('thead', null, h('tr', null, ['Saved', 'By', 'Status', 'Words', ''].map(function (t) { return h('th', { scope: 'col', text: t }); }))),
          h('tbody', null, j.versions.map(function (v) {
            return h('tr', null, h('td', { text: new Date(v.at).toLocaleString() }), h('td', { text: v.by }), h('td', null, chip(v.status)), h('td', { text: v.words }), h('td', null, btn('Bring back', { sm: true, on: function () {
              api('GET', '/versions/' + encodeURIComponent(v.id)).then(function (x) {
                SECTIONS.forEach(function (s) { M.sections[s.key] = x.version.sections[s.key] || ''; });
                secs.forEach(function (el, i) { var ta = el.querySelector('textarea'); ta.value = M.sections[SECTIONS[i].key]; grow(ta); });
                mark(); drawBuild(); close(); toast('That version is in the editor. Press Save to keep it.');
              }, fail);
            } })));
          })))) : h('p', { class: 'ad-muted', text: 'No saved versions yet.' });
        close = dialog('History of ' + L.n, list);
      }, fail);
    }

    drawTop(); drawSide();
    var notes = [];
    if (P) notes.push(h('div', { class: 'ad-note' + (P.found === 8 ? '' : ' warn') }, icon(P.found === 8 ? 'check' : 'x', 18), h('span', null, 'Filled from your pasted text: ' + P.found + ' of 8 sections. Check it, then press Save.' + (P.notSorted.length ? ' Some text came before the first heading; it is on the paste page.' : ''))));
    if (!A && !P) notes.push(h('div', { class: 'ad-note' }, h('span', null, 'This lesson has no text yet. Write it here section by section, or ', h('a', { href: '#/paste/' + id + '?course=' + encodeURIComponent(L.course), text: 'paste the whole article at once' }), '.')));
    shell('#/articles', [h('div', { class: 'ad-crumb' }, h('a', { href: '#/articles?course=' + encodeURIComponent(L.course), text: 'Articles' }), ' / ' + L.courseTitle + ' / Module ' + L.module), topBox, notes,
      h('div', { class: 'ad-cols' }, h('div', { class: 'wide' }, secs), side)]);
    S.save = function () { if (S.dirty) save().catch(fail); };
  }
  function helpBody() {
    var row = function (what, how) { return h('div', null, h('b', { text: what }), h('pre', { text: how })); };
    return h('div', { style: 'display: flex; flex-direction: column; gap: 8px' },
      row('Bold and code words', '**important** and `FIO1DIR`'),
      row('A box for the main idea', '> A pin is a switch the program can flip.'),
      row('A list', '- first point\n- second point'),
      row('A table', '| Register | Bits | What it does |\n| FIO1DIR | 18 | 1 makes P1.18 an output |'),
      row('A register picture', '```bits\nFIO1DIR\n18 DIR18 = 1 P1.18 is an output\n```'),
      row('Code (this is what gets built)', '```c\n#include "lpc17xx.h"\nint main(void) { ... }\n```'),
      row('The simulator button (loads this lesson\'s circuit and code)', '[Open in simulator](/simulator/?lesson=lesson-id)'),
      row('A picture or diagram', '![The LED blinking](https://… or /assets/img/…)'),
      h('p', { class: 'ad-small', style: 'margin: 0', text: 'Press Ctrl+S (or Cmd+S) to save. Tab in the code box puts in four spaces.' }));
  }

  // ---------- courses ----------
  function pageCourses() {
    shell('#/courses', [loading()]);
    api('GET', '/courses').then(function (d) {
      shell('#/courses', [top('Courses', 'The courses on the website, in the order they are shown.'),
        h('div', { class: 'ad-tw' }, h('table', { class: 'ad-t' }, h('thead', null, h('tr', null, ['Course', 'Board', 'Modules', 'Lessons', 'Published', ''].map(function (t, i) { return h('th', { scope: 'col', class: i > 1 && i < 5 ? 'num' : null, text: t }); }))),
          h('tbody', null, d.courses.map(function (c) {
            return h('tr', null, h('th', { scope: 'row' }, h('a', { href: '#/course/' + c.slug, text: c.title })), h('td', { text: c.board || '' }), h('td', { class: 'num', text: c.modules }), h('td', { class: 'num', text: c.lessons }), h('td', { class: 'num', text: c.published }),
              h('td', null, btn(can('course.edit') ? 'Edit modules and lessons' : 'See modules and lessons', { sm: true, href: '#/course/' + c.slug }), ' ', btn('Articles', { sm: true, href: '#/articles?course=' + c.slug })));
          })))),
        h('p', { class: 'ad-small', style: 'margin: 0', text: 'A course with no modules shows as "coming soon" on the website.' })]);
    }, function (e) { fail(e); shell('#/courses', [top('Courses'), h('p', { class: 'ad-err', text: e.message })]); });
  }
  function pageCourse(slug) {
    shell('#/courses', [loading()]);
    api('GET', '/courses/' + encodeURIComponent(slug)).then(function (d) { courseBuilder(d.course, d.status); }, function (e) { fail(e); shell('#/courses', [top('Course'), h('p', { class: 'ad-err', text: e.message })]); });
  }
  function courseBuilder(c, statusOf) {
    var edit = can('course.edit');
    var parts = JSON.parse(JSON.stringify(c.parts || []));
    if (!parts.length) parts.push({ title: 'Part 1', modules: [] });
    var ns = parts.reduce(function (a, p) { return a.concat(p.modules.map(function (m) { return +m.n; })); }, []).filter(function (n) { return isFinite(n); });
    var first = ns.length ? Math.min.apply(null, ns.concat([1])) : 1;   // the LPC1768 course starts at Module 0
    var box = h('div', { style: 'display: flex; flex-direction: column; gap: 18px' });
    var saveBtn = btn('Saved', { pri: true, disabled: true, on: function () {
      saveBtn.disabled = true;
      api('PUT', '/courses/' + encodeURIComponent(c.slug), { title: c.title, price: c.price, parts: parts }).then(function (j) {
        S.dirty = false; c = j.course; parts = JSON.parse(JSON.stringify(c.parts)); saveBtn.lastChild.textContent = 'Saved'; draw(); toast('Saved. The website updates in a few seconds.');
      }, function (e) { saveBtn.disabled = false; fail(e); });
    } });
    var changed = function () { S.dirty = true; saveBtn.disabled = false; saveBtn.lastChild.textContent = 'Save changes'; draw(); };
    var soft = function () { S.dirty = true; saveBtn.disabled = false; saveBtn.lastChild.textContent = 'Save changes'; };
    var move = function (arr, i, by) { var j = i + by; if (j < 0 || j >= arr.length) return; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; changed(); };
    var ib = function (label, ic, on, dis) { return h('button', { type: 'button', class: 'ad-ib', 'aria-label': label, title: label, onclick: on, disabled: dis || !edit }, ic ? icon(ic, 16) : label); };
    function draw() {
      var mn = first;
      put(box, parts.map(function (p, pi) {
        return h('section', { class: 'ad-part ad-card' },
          h('div', { class: 'hdr' }, h('input', { class: 'ad-in', value: p.title, 'aria-label': 'Part title', readOnly: !edit, oninput: function () { p.title = this.value; soft(); } }),
            ib('Move part up', 'up', function () { move(parts, pi, -1); }, pi === 0), ib('Move part down', 'down', function () { move(parts, pi, 1); }, pi === parts.length - 1),
            ib('Remove part', 'x', function () { if (p.modules.length) { toast('Move or remove its modules first.'); return; } parts.splice(pi, 1); changed(); }, parts.length < 2)),
          p.modules.map(function (m, mi) {
            var n = mn++;
            return h('div', { class: 'ad-mod' },
              h('div', { class: 'hdr' }, h('b', { class: 'mono', text: 'Module ' + n }), h('input', { class: 'ad-in', value: m.title, 'aria-label': 'Module ' + n + ' title', readOnly: !edit, oninput: function () { m.title = this.value; soft(); } }),
                h('label', { class: 'ad-check' }, h('input', { type: 'checkbox', checked: !!m.free, disabled: !edit, onchange: function () { m.free = this.checked; soft(); } }), 'Free'),
                ib('Move module up', 'up', function () { if (mi > 0) move(p.modules, mi, -1); else if (pi > 0) { parts[pi - 1].modules.push(p.modules.shift()); changed(); } }, pi === 0 && mi === 0),
                ib('Move module down', 'down', function () { if (mi < p.modules.length - 1) move(p.modules, mi, 1); else if (pi < parts.length - 1) { parts[pi + 1].modules.unshift(p.modules.pop()); changed(); } }, pi === parts.length - 1 && mi === p.modules.length - 1),
                ib('Remove module', 'x', function () { if (m.lessons.some(function (L) { return statusOf[L.id]; }) && !confirm('Some lessons of this module have text. The text is kept but will not show on the website. Remove the module?')) return; p.modules.splice(mi, 1); changed(); })),
              h('textarea', { class: 'ad-ta', rows: 2, style: 'min-height: 56px', value: m.desc || '', placeholder: 'One line about the module', 'aria-label': 'Module ' + n + ' description', readOnly: !edit, oninput: function () { m.desc = this.value; soft(); } }),
              m.lessons.map(function (L, li) {
                return h('div', { class: 'ad-les' }, h('span', { class: 'ln', text: n + '.' + (li + 1) }),
                  h('input', { class: 'ad-in', value: L.title, 'aria-label': 'Lesson ' + n + '.' + (li + 1) + ' title', readOnly: !edit, oninput: function () { L.title = this.value; soft(); } }),
                  h('select', { class: 'ad-sel', 'aria-label': 'Kind', disabled: !edit, onchange: function () { L.type = this.value; soft(); } }, [['article', 'Lesson'], ['lab', 'Lab'], ['video', 'Video']].map(function (o) { return h('option', { value: o[0], selected: (L.type || 'article') === o[0], text: o[1] }); })),
                  h('input', { class: 'ad-in', type: 'number', min: 1, max: 240, value: L.minutes || 10, 'aria-label': 'Minutes', title: 'Minutes', readOnly: !edit, oninput: function () { L.minutes = +this.value; soft(); } }),
                  statusOf[L.id] ? chip(statusOf[L.id]) : chip('none'),
                  ib('Move lesson up', 'up', function () { move(m.lessons, li, -1); }, li === 0), ib('Move lesson down', 'down', function () { move(m.lessons, li, 1); }, li === m.lessons.length - 1),
                  ib('Remove lesson', 'x', function () { if (statusOf[L.id] && !confirm('This lesson has text. The text is kept but will not show on the website. Remove it?')) return; m.lessons.splice(li, 1); changed(); }),
                  L.id ? h('a', { href: '#/edit/' + L.id, class: 'ad-small', style: 'font-weight: 600', text: 'Write' }) : null);
              }),
              edit ? h('div', null, btn('Add a lesson', { sm: true, icon: 'plus', on: function () { m.lessons.push({ title: 'New lesson', type: 'article', minutes: 10 }); changed(); } })) : null);
          }),
          edit ? h('div', null, btn('Add a module', { sm: true, icon: 'plus', on: function () { p.modules.push({ title: 'New module', free: false, desc: '', lessons: [] }); changed(); } })) : null);
      }), edit ? h('div', null, btn('Add a part', { icon: 'plus', on: function () { parts.push({ title: 'Part ' + (parts.length + 1), modules: [] }); changed(); } })) : null);
    }
    draw();
    shell('#/courses', [h('div', { class: 'ad-crumb' }, h('a', { href: '#/courses', text: 'Courses' }), ' / ' + c.title),
      top(c.title, edit ? 'Change titles, move modules and lessons, add new ones. Numbers follow the order. Nothing changes on the website until you save.' : 'Only editors and admins can change the course.', edit ? [saveBtn] : null),
      h('div', { class: 'ad-note warn' }, h('span', null, 'Moving a lesson changes its number and its web address. Its text stays with it.')), box]);
  }

  // ---------- Community projects ----------
  function pageProjects() {
    shell('#/projects', [loading()]);
    api('GET', '/projects').then(function (d) {
      var q = '', board = '', body = h('tbody'), sharedBox = h('div', null, h('p', { class: 'ad-small', text: 'Loading…' }));
      var B = { bluepill: 'Blue Pill', lpc1768: 'LPC1768', nucleo: 'NUCLEO-F411RE' };
      var draw = function () {
        body.replaceChildren();
        d.projects.filter(function (p) { return (!board || p.board === board) && (!q || p.title.toLowerCase().indexOf(q) >= 0); }).forEach(function (p) {
          var put = function (k, v, box) {
            var b = {}; b[k] = v; box.disabled = true;
            api('PUT', '/projects/' + encodeURIComponent(p.id), b).then(function (j) { p.hidden = j.project.hidden; p.featured = j.project.featured; toast(k === 'hidden' ? (v ? 'Hidden from Community.' : 'Shown on Community.') : (v ? 'Featured at the top.' : 'No longer featured.')); }, function (e) { box.checked = !v; fail(e); }).then(function () { box.disabled = !can('project.review'); });
          };
          body.appendChild(h('tr', null, h('th', { scope: 'row' }, h('a', { href: '/simulator/?example=' + encodeURIComponent(p.id), target: '_blank', rel: 'noopener', text: p.title })), h('td', { text: B[p.board] || p.board }), h('td', { class: 'num', text: p.parts }),
            h('td', null, h('label', { class: 'ad-check' }, h('input', { type: 'checkbox', checked: !p.hidden, disabled: !can('project.review'), onchange: function () { put('hidden', !this.checked, this); } }), 'Shown')),
            h('td', null, h('label', { class: 'ad-check' }, h('input', { type: 'checkbox', checked: p.featured, disabled: !can('project.review'), onchange: function () { put('featured', this.checked, this); } }), 'Featured'))));
        });
      };
      shell('#/projects', [top('Community projects', 'The ready-made projects on the Community page. Hide one to take it off the page; feature one to put it first.'),
        h('div', { class: 'ad-acts' }, h('input', { class: 'ad-in', type: 'search', placeholder: 'Search projects', 'aria-label': 'Search projects', style: 'flex: 1 1 220px; width: auto', oninput: function () { q = this.value.toLowerCase(); draw(); } }),
          h('select', { class: 'ad-sel', style: 'width: auto', 'aria-label': 'Board', onchange: function () { board = this.value; draw(); } }, h('option', { value: '', text: 'All boards' }), h('option', { value: 'bluepill', text: 'Blue Pill' }), h('option', { value: 'lpc1768', text: 'LPC1768' }))),
        h('div', { class: 'ad-tw' }, h('table', { class: 'ad-t' }, h('thead', null, h('tr', null, ['Project', 'Board', 'Parts', 'On the website', 'Top of the page'].map(function (t, i) { return h('th', { scope: 'col', class: i === 2 ? 'num' : null, text: t }); }))), body)),
        h('h2', { style: 'margin: 18px 0 0; font-size: 20px', text: 'Shared by students' }),
        h('p', { class: 'ad-small', style: 'margin: 0', text: 'Projects students shared from the simulator. They show on the Community page at once; untick Shown to take one off.' }),
        sharedBox]);
      draw();
      api('GET', '/shared').then(function (sd) {
        var list = sd.projects || [];
        if (!list.length) { sharedBox.replaceChildren(h('p', { class: 'ad-small', text: 'No student has shared a project yet.' })); return; }
        var tb = h('tbody');
        list.forEach(function (p) {
          tb.appendChild(h('tr', null, h('th', { scope: 'row' }, h('a', { href: '/simulator/?shared=' + encodeURIComponent(p.id), target: '_blank', rel: 'noopener', text: p.title })),
            h('td', { text: p.author }), h('td', { text: B[p.board] || p.board }), h('td', { text: (p.created || '').slice(0, 10) }), h('td', { class: 'num', text: String(p.remixes || 0) }),
            h('td', null, h('label', { class: 'ad-check' }, h('input', { type: 'checkbox', checked: !p.hidden, disabled: !can('project.review'), onchange: function () {
              var box = this; box.disabled = true;
              api('PUT', '/shared/' + encodeURIComponent(p.id), { hidden: !box.checked }).then(function (j) { p.hidden = j.project.hidden; toast(p.hidden ? 'Taken off the Community page.' : 'Shown on the Community page again.'); box.disabled = false; }, function (e) { box.checked = !box.checked; box.disabled = false; fail(e); });
            } }), 'Shown'))));
        });
        sharedBox.replaceChildren(h('div', { class: 'ad-tw' }, h('table', { class: 'ad-t' }, h('thead', null, h('tr', null, ['Project', 'By', 'Board', 'Shared on', 'Remixes', 'On the website'].map(function (t, i) { return h('th', { scope: 'col', class: i === 4 ? 'num' : null, text: t }); }))), tb)));
      }, function (e) { sharedBox.replaceChildren(h('p', { class: 'ad-err', text: e.message })); });
    }, function (e) { fail(e); shell('#/projects', [top('Community projects'), h('p', { class: 'ad-err', text: e.message })]); });
  }

  // ---------- students (admins only: the list shows email addresses) ----------
  function pageStudents() {
    shell('#/students', [loading()]);
    api('GET', '/students').then(function (d) {
      var q = '', body = h('tbody'), list = d.students || [];
      var day = function (iso) { return String(iso || '').slice(0, 10); };
      var draw = function () {
        body.replaceChildren();
        list.filter(function (s) { return !q || (s.name + ' ' + s.email).toLowerCase().indexOf(q) >= 0; }).forEach(function (s) {
          body.appendChild(h('tr', null, h('th', { scope: 'row', text: s.name || '(no name)' }), h('td', { text: s.email }), h('td', { text: s.google && s.password ? 'Google and password' : s.google ? 'Google' : 'Password' }),
            h('td', { text: day(s.created) }), h('td', { text: day(s.lastActive) }), h('td', { class: 'num', text: String(s.lessons) }), h('td', { class: 'num', text: String(s.labs) }),
            h('td', { class: 'num', text: String(s.practice) }), h('td', { class: 'num', text: s.projects + (s.shared ? ' (' + s.shared + ' shared)' : '') })));
        });
      };
      shell('#/students', [top('Students', list.length + (list.length === 1 ? ' student has' : ' students have') + ' an account. Most recently active first.'),
        h('div', { class: 'ad-acts' }, h('input', { class: 'ad-in', type: 'search', placeholder: 'Search by name or email', 'aria-label': 'Search students', style: 'flex: 1 1 220px; width: auto', oninput: function () { q = this.value.toLowerCase(); draw(); } })),
        h('div', { class: 'ad-tw' }, h('table', { class: 'ad-t' }, h('thead', null, h('tr', null, ['Name', 'Email', 'Signs in with', 'Joined', 'Last active', 'Lessons done', 'Labs solved', 'Practice solved', 'Projects'].map(function (t, i) { return h('th', { scope: 'col', class: i >= 5 ? 'num' : null, text: t }); }))), body))]);
      draw();
    }, function (e) { fail(e); shell('#/students', [top('Students'), h('p', { class: 'ad-err', text: e.message })]); });
  }

  // ---------- messages from the Contact page (admins only: they hold email addresses) ----------
  function pageMessages() {
    shell('#/messages', [loading()]);
    api('GET', '/messages').then(function (d) {
      var list = d.messages || [], show = 'open', box = h('div');
      var TOPIC = { classroom: 'Classroom', question: 'Question', problem: 'Something broken', other: 'Other' };
      var ROLEC = { student: 'Student', teacher: 'Teacher', college: 'College or school', other: 'Other' };
      var draw = function () {
        var rows = list.filter(function (m) { return show === 'all' || !m.done; });
        if (!rows.length) return box.replaceChildren(h('p', { class: 'ad-small', text: show === 'all' ? 'No messages yet.' : 'No open messages. Everything is answered.' }));
        box.replaceChildren.apply(box, rows.map(function (m) {
          var del = btn('Delete', { sm: true, bad: true, on: function () {
            if (del.dataset.sure !== '1') { del.dataset.sure = '1'; del.querySelector('span').textContent = 'Delete for good?'; return; }
            api('DELETE', '/messages/' + m.id).then(function () { list = list.filter(function (x) { return x !== m; }); draw(); }, fail);
          } });
          return h('div', { class: 'ad-card', 'data-msg': m.id, style: 'display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px' + (m.done ? '; opacity: .65' : '') },
            h('div', { style: 'display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline' }, h('b', { text: m.name }), h('a', { href: 'mailto:' + m.email, text: m.email }),
              chip(m.topic === 'classroom' ? 'review' : 'draft', TOPIC[m.topic] || m.topic), h('span', { class: 'ad-small', text: (ROLEC[m.role] || m.role) + (m.org ? ' · ' + m.org : '') + (m.size ? ' · ' + m.size + ' students' : '') + ' · ' + when(m.created) })),
            h('p', { style: 'margin: 0; white-space: pre-wrap', text: m.message }),
            h('div', { class: 'ad-acts' }, btn(m.done ? 'Mark as open' : 'Mark as answered', { sm: true, icon: m.done ? null : 'check', on: function () {
              api('PUT', '/messages/' + m.id, { done: !m.done }).then(function (r) { m.done = r.message.done; draw(); }, fail);
            } }), del));
        }));
      };
      var tabs = h('div', { class: 'ad-acts' }, [['open', 'Open'], ['all', 'All']].map(function (t) {
        return btn(t[1], { sm: true, pri: show === t[0], on: function () { show = t[0]; tabs.querySelectorAll('.ad-btn').forEach(function (b, i) { b.classList.toggle('pri', ['open', 'all'][i] === show); }); draw(); } });
      }));
      var open = list.filter(function (m) { return !m.done; }).length;
      shell('#/messages', [top('Messages', 'From the Contact page. ' + open + (open === 1 ? ' message is' : ' messages are') + ' open. Answer by email, then mark it answered.'), tabs, box]);
      draw();
    }, function (e) { fail(e); shell('#/messages', [top('Messages'), h('p', { class: 'ad-err', text: e.message })]); });
  }

  // ---------- team ----------
  function pageTeam() {
    shell('#/team', [loading()]);
    api('GET', '/team').then(function (d) {
      var admin = can('team.manage');
      var linkBox = h('div');
      var em = h('input', { class: 'ad-in', type: 'email', placeholder: 'name@example.com', autocomplete: 'off' });
      var rl = h('select', { class: 'ad-sel' }, ['writer', 'editor', 'admin'].map(function (r) { return h('option', { value: r, text: ROLE[r] }); }));
      var invite = admin ? h('form', { class: 'ad-card', onsubmit: function (e) {
        e.preventDefault();
        api('POST', '/team/invite', { email: em.value, role: rl.value }).then(function (j) {
          var inp = h('input', { class: 'ad-in mono', readOnly: true, value: j.link, 'aria-label': 'Invite link', onfocus: function () { this.select(); } });
          linkBox.replaceChildren(h('div', { class: 'ad-note' }, h('div', { style: 'display: flex; flex-direction: column; gap: 10px; width: 100%; min-width: 0' },
            h('b', { text: 'Invite link for ' + em.value }), inp,
            h('div', { class: 'ad-acts' }, btn('Copy link', { pri: true, on: function () { (navigator.clipboard ? navigator.clipboard.writeText(j.link) : Promise.reject()).then(function () { toast('Copied. Send it on WhatsApp or email.'); }, function () { inp.select(); toast('Press Ctrl+C to copy.'); }); } })),
            h('span', { class: 'ad-small', text: 'Send it to them yourself. It works once, for ' + j.days + ' days. Anyone with the link can join as ' + ROLE[rl.value].toLowerCase() + ', so send it only to them.' }))));
          em.value = ''; setTimeout(function () { pageTeamLists(); }, 0);
        }, fail);
      } }, h('h2', { text: 'Invite someone' }), h('div', { class: 'ad-acts', style: 'align-items: flex-end' }, h('div', { style: 'flex: 2 1 220px' }, field('Their email', em)), h('div', { style: 'flex: 1 1 140px' }, field('Role', rl)), h('button', { class: 'ad-btn pri', type: 'submit' }, 'Make invite link')), linkBox) : null;
      var lists = h('div', { style: 'display: flex; flex-direction: column; gap: 16px' });
      function pageTeamLists() { api('GET', '/team').then(function (x) { d = x; drawLists(); }, fail); }
      function drawLists() {
        var owner = d.users.filter(function (u) { return u.role === 'admin'; }).map(function (u) { return u.email; });
        put(lists, h('div', { class: 'ad-tw' }, h('table', { class: 'ad-t' }, h('thead', null, h('tr', null, ['Name', 'Email', 'Role', 'Status', 'Last active', ''].map(function (t) { return h('th', { scope: 'col', text: t }); }))),
          h('tbody', null, d.users.map(function (u) {
            var me = u.email === S.user.email;
            var roleSel = admin && !me ? h('select', { class: 'ad-sel', style: 'width: auto; min-height: 36px', 'aria-label': 'Role of ' + u.email, onchange: function () {
              var v = this.value; api('PUT', '/team/' + encodeURIComponent(u.email), { role: v }).then(function () { toast('Role changed.'); u.role = v; }, function (e) { fail(e); pageTeamLists(); });
            } }, ['writer', 'editor', 'admin'].map(function (r) { return h('option', { value: r, selected: u.role === r, text: ROLE[r] }); })) : document.createTextNode(ROLE[u.role] || u.role);
            var acts = admin && !me ? [u.status !== 'invited' ? btn(u.status === 'disabled' ? 'Turn on' : 'Turn off', { sm: true, on: function () {
              api('PUT', '/team/' + encodeURIComponent(u.email), { status: u.status === 'disabled' ? 'active' : 'disabled' }).then(function () { toast('Changed.'); pageTeamLists(); }, fail);
            } }) : null, ' ', btn('Remove', { sm: true, bad: true, on: function () {
              if (confirm('Remove ' + (u.name || u.email) + ' from the team? They are signed out at once.')) api('DELETE', '/team/' + encodeURIComponent(u.email)).then(function () { toast('Removed.'); pageTeamLists(); }, fail);
            } })] : null;
            return h('tr', null, h('th', { scope: 'row', text: (u.name || '–') + (me ? ' (you)' : '') }), h('td', { text: u.email }), h('td', null, roleSel),
              h('td', null, chip(u.status === 'active' ? 'published' : u.status === 'invited' ? 'review' : 'hidden', u.status === 'active' ? 'Active' : u.status === 'invited' ? 'Invited' : 'Turned off')), h('td', { class: 'ad-small', text: when(u.lastActive) || 'never' }), h('td', null, acts));
          })))),
          d.invites.length ? h('div', { class: 'ad-card' }, h('h2', { text: 'Invite links not used yet' }), h('div', { class: 'ad-list' }, d.invites.map(function (i) {
            return h('div', { class: 'ad-acts', style: 'justify-content: space-between' }, h('span', null, h('b', { text: i.email }), h('span', { class: 'ad-small', text: ROLE[i.role] + ' · works until ' + new Date(i.expires).toLocaleDateString() })),
              btn('Cancel link', { sm: true, on: function () { api('DELETE', '/team/invite/' + i.id).then(function () { toast('Link cancelled.'); pageTeamLists(); }, fail); } }));
          }))) : null);
      }
      drawLists();
      shell('#/team', [top('Team and roles', 'Who can sign in to the admin, and what each person can do.', admin ? [btn('Activity log', { href: '#/activity' }), btn('Sign everyone else out', { on: function () { if (confirm('Sign out every other person on every device? Use this if a password may have leaked.')) api('POST', '/team/sign-out-all').then(function () { toast('Everyone else is signed out.'); }, fail); } })] : null),
        h('div', { class: 'ad-cols' }, h('div', { class: 'wide' }, invite, lists),
          h('aside', { class: 'side' }, h('div', { class: 'ad-card' }, h('h2', { text: 'What each role can do' }), h('div', { class: 'ad-list' },
            h('div', null, h('b', { text: 'Writer' }), h('span', { class: 'ad-muted', text: 'Writes lessons and sends them for review. Cannot publish.' })),
            h('div', null, h('b', { text: 'Editor' }), h('span', { class: 'ad-muted', text: 'Also publishes and hides lessons, changes courses and reviews Community projects.' })),
            h('div', null, h('b', { text: 'Admin' }), h('span', { class: 'ad-muted', text: 'Everything: also deletes, invites and removes people, and sees the activity log.' })))))) ]);
    }, function (e) { fail(e); shell('#/team', [top('Team and roles'), h('p', { class: 'ad-err', text: e.message })]); });
  }
  function pageActivity() {
    shell('#/team', [loading()]);
    api('GET', '/activity').then(function (d) {
      shell('#/team', [h('div', { class: 'ad-crumb' }, h('a', { href: '#/team', text: 'Team and roles' }), ' / Activity'), top('Activity log', 'The last 200 changes, newest first.'),
        h('div', { class: 'ad-tw' }, h('table', { class: 'ad-t' }, h('thead', null, h('tr', null, ['When', 'Who', 'What', 'Details'].map(function (t) { return h('th', { scope: 'col', text: t }); }))),
          h('tbody', null, d.items.map(function (a) { return h('tr', null, h('td', { class: 'ad-small', text: new Date(a.at).toLocaleString() }), h('td', { text: a.by }), h('td', { text: cap(a.action) + (a.target ? ': ' + a.target : '') }), h('td', { class: 'ad-small', text: a.detail })); }))))]);
    }, function (e) { fail(e); shell('#/team', [top('Activity log'), h('p', { class: 'ad-err', text: e.message })]); });
  }
  function pageMe() {
    var nm = h('input', { class: 'ad-in', value: S.user.name || '', autocomplete: 'name' }), cur = h('input', { class: 'ad-in', type: 'password', autocomplete: 'current-password' }), P = passwordFields();
    shell('', [top('My account', S.user.email + ' · ' + ROLE[S.user.role]),
      h('div', { class: 'ad-cols' }, h('div', { class: 'wide' },
        h('form', { class: 'ad-card', onsubmit: function (e) { e.preventDefault(); api('PUT', '/me', { name: nm.value }).then(function (j) { S.user = j.user; toast('Name saved.'); pageMe(); }, fail); } }, h('h2', { text: 'Your name' }), field('Shown to the team and on lessons you write', nm), h('div', null, h('button', { class: 'ad-btn pri', type: 'submit' }, 'Save name'))),
        h('form', { class: 'ad-card', onsubmit: function (e) {
          e.preventDefault(); var pw; try { pw = P.check(); } catch (x) { toast(x.message); return; }
          api('PUT', '/me', { password: cur.value, newPassword: pw }).then(function () { toast('Password changed. Your other devices are signed out.'); pageMe(); }, fail);
        } }, h('h2', { text: 'Change your password' }), field('Current password', cur), P.els, h('div', null, h('button', { class: 'ad-btn pri', type: 'submit' }, 'Change password')))), h('aside', { class: 'side' }))]);
  }

  // ---------- routing ----------
  function route() {
    var hash = location.hash || '#/';
    var m = hash.match(/^#setup=([\w-]+)$/); if (m) return showSetup(m[1]);
    m = hash.match(/^#invite=([\w-]+)$/); if (m) return showInvite(m[1]);
    if (!S.user) return showSignIn();
    var q = hash.indexOf('?'), path = q >= 0 ? hash.slice(1, q) : hash.slice(1), params = new URLSearchParams(q >= 0 ? hash.slice(q + 1) : '');
    S.save = null;
    if (path === '/' || path === '') return pageDashboard();
    if (path === '/articles') return pageArticles(params);
    if ((m = path.match(/^\/paste(?:\/([\w-]+))?$/))) return pagePaste(params, m[1]);
    if ((m = path.match(/^\/edit\/([\w-]+)$/))) return pageEditor(m[1]);
    if (path === '/courses') return pageCourses();
    if ((m = path.match(/^\/course\/([\w-]+)$/))) return pageCourse(m[1]);
    if (path === '/projects') return pageProjects();
    if (path === '/students') return pageStudents();
    if (path === '/messages') return pageMessages();
    if (path === '/team') return pageTeam();
    if (path === '/activity') return pageActivity();
    if (path === '/me') return pageMe();
    shell('', [top('Page not found', 'This admin page does not exist.'), btn('Go to the dashboard', { href: '#/' })]);
  }
  window.addEventListener('hashchange', function () {
    if (S.dirty && location.hash !== S.lastHash) {
      if (!confirm('You have changes that are not saved. Leave this page and lose them?')) { history.replaceState(null, '', S.lastHash || '#/'); return; }
      S.dirty = false;
    }
    S.lastHash = location.hash; route();
  });
  window.addEventListener('beforeunload', function (e) { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && S.save) { e.preventDefault(); S.save(); } });
  window.addEventListener('storage', function (e) { if (e.key === 'pf-theme' && (e.newValue === 'light' || e.newValue === 'dark')) document.documentElement.setAttribute('data-pf-theme', e.newValue); });
  function start() { S.lastHash = location.hash; route(); }
  api('GET', '/session').then(function (j) { S.user = j.user; S.store = j.store; start(); }, function (e) { app.replaceChildren(h('div', { class: 'ad-auth' }, h('p', { class: 'ad-err', text: e.message }))); });
})();
