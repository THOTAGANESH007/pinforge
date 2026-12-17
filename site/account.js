/* PinForge accounts in the browser: the header's Log in / account button, the sign-in page (/signin/), the sign-in card that covers
   the simulator and the practice pages for guests (lessons stay free to read), and keeping this browser's progress in step with the
   account (server: admin/accounts.js).
   Progress stays in localStorage, where the pages already read and write it: pf-progress (lessons done), pf-last, pf-solved (labs),
   pf-practice and pf-code:<problem>. Signed in, every change is sent to the account (after 1.5 s of quiet) with the revision it was
   based on; each page load takes the account's copy. pf-sync = {key, rev, dirty} says whose copy this browser holds.
   Without the account server (a plain static host) nothing changes: no card, no sync. */
(function () {
  'use strict';
  if (window.PFACC) return;
  var API = '/api/account', KEYS = ['pf-progress', 'pf-last', 'pf-solved', 'pf-practice'], CODE = 'pf-code:', META = 'pf-sync';
  var ls = null; try { ls = window.localStorage; ls.getItem('x'); } catch (e) { ls = null; }
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var here = function () { return location.pathname + location.search; };
  var signinUrl = function (next) { return '/signin/?next=' + encodeURIComponent(next || here()); };
  var ACC = window.PFACC = { ready: false, on: false, user: null, signinUrl: signinUrl };

  // the account's styles (header button, guest card), once per page
  if (!$('link[href="/assets/account.css"]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/account.css'; document.head.appendChild(l); }

  function api(method, path, body) {
    var o = { method: method, credentials: 'same-origin', headers: { 'X-PF': '1' } };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(API + path, o).then(function (r) { return r.json().catch(function () { return { ok: false, error: 'The server did not answer properly.' }; }).then(function (j) { j.status = r.status; return j; }); });
  }

  // ---------- this browser's copy of the progress ----------
  function readLocal() {
    var g = function (k, d) { try { return JSON.parse(ls.getItem(k) || 'null') || d; } catch (e) { return d; } };
    var doc = { lessons: g('pf-progress', {}), last: g('pf-last', {}), solved: g('pf-solved', []), practice: g('pf-practice', {}), code: {} };
    for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (k && k.indexOf(CODE) === 0) doc.code[k.slice(CODE.length)] = ls.getItem(k); }
    return doc;
  }
  var applying = false;
  function writeLocal(doc) {   // returns the keys whose value changed
    var changed = [], set = function (k, v) { if (ls.getItem(k) !== v) { changed.push(k); if (v == null) ls.removeItem(k); else ls.setItem(k, v); } };
    applying = true;
    try {
      set('pf-progress', JSON.stringify(doc.lessons || {}));
      set('pf-last', JSON.stringify(doc.last || {}));
      set('pf-solved', JSON.stringify(doc.solved || []));
      set('pf-practice', JSON.stringify(doc.practice || {}));
      var code = doc.code || {}, old = [];
      for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (k && k.indexOf(CODE) === 0 && !(k.slice(CODE.length) in code)) old.push(k); }
      old.forEach(function (k) { set(k, null); });
      Object.keys(code).forEach(function (id) { set(CODE + id, code[id]); });
    } finally { applying = false; }
    return changed;
  }
  function hasLocal(doc) { return Object.keys(doc.lessons).length || doc.solved.length || Object.keys((doc.practice || {}).solved || {}).length || Object.keys(doc.code).length; }
  function clearLocal() { applying = true; try { KEYS.concat(META).forEach(function (k) { ls.removeItem(k); }); var c = []; for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (k && k.indexOf(CODE) === 0) c.push(k); } c.forEach(function (k) { ls.removeItem(k); }); } finally { applying = false; } }
  var meta = function () { try { return JSON.parse(ls.getItem(META) || 'null'); } catch (e) { return null; } };
  var setMeta = function (m) { applying = true; try { ls.setItem(META, JSON.stringify(m)); } finally { applying = false; } };
  function announce(changed) {   // pages that read the progress at load show the account's copy
    if (!changed.length) return;
    changed.forEach(function (k) { try { window.dispatchEvent(new StorageEvent('storage', { key: k })); } catch (e) {} });
    if (changed.indexOf('pf-practice') >= 0 && /^\/practice\//.test(location.pathname) && !sessionStorage.getItem('pf-synced-reload')) { sessionStorage.setItem('pf-synced-reload', '1'); location.reload(); }
    else sessionStorage.removeItem('pf-synced-reload');
  }

  // ---------- sending changes ----------
  var timer = null, sending = false;
  function push(keepalive) {
    var m = meta(); if (!ACC.user || !m || m.key !== ACC.user.key || !m.dirty) return;
    if (sending && !keepalive) { clearTimeout(timer); timer = setTimeout(push, 800); return; }
    sending = true;
    var body = JSON.stringify({ base: m.rev, doc: readLocal() });
    fetch(API + '/progress', { method: 'PUT', credentials: 'same-origin', keepalive: !!keepalive && body.length < 60000, headers: { 'X-PF': '1', 'Content-Type': 'application/json' }, body: body })
      .then(function (r) { return r.json(); }).then(function (j) {
        sending = false;
        if (!j.ok) return;
        var cur = meta(), dirtyAgain = cur && cur.dirty && cur.edit !== m.edit;   // a change while this one was on its way: send again
        var changed = j.merged ? writeLocal(j.doc) : [];
        setMeta({ key: ACC.user.key, rev: j.rev, dirty: !!dirtyAgain, edit: cur && cur.edit });
        announce(changed);
        if (dirtyAgain) schedule();
      }).catch(function () { sending = false; });
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(push, 1500); }
  function changedLocally() {
    if (applying || !ACC.user) return;
    var m = meta(); if (!m || m.key !== ACC.user.key) return;
    m.dirty = true; m.edit = (m.edit || 0) + 1; setMeta(m); schedule();
  }
  if (ls) {
    var S = Storage.prototype, oSet = S.setItem, oDel = S.removeItem;
    var tracked = function (k) { k = String(k); return KEYS.indexOf(k) >= 0 || k.indexOf(CODE) === 0; };
    S.setItem = function (k, v) { oSet.call(this, k, v); if (this === ls && tracked(k)) changedLocally(); };
    S.removeItem = function (k) { oDel.call(this, k); if (this === ls && tracked(k)) changedLocally(); };
    window.addEventListener('pagehide', function () { push(true); });
  }

  // ---------- on every page load, signed in: take the account's copy ----------
  function sync() {
    if (!ls || !ACC.user) return Promise.resolve();
    return api('GET', '/progress').then(function (j) {
      if (!j.ok) return;
      var m = meta(), key = ACC.user.key, local = readLocal();
      if (!m && hasLocal(local)) {   // progress from before accounts: it joins the account (once)
        return api('PUT', '/progress', { base: -1, doc: local }).then(function (k) { if (!k.ok) return; var c = writeLocal(k.doc); setMeta({ key: key, rev: k.rev, dirty: false }); announce(c); });
      }
      if (m && m.key === key && m.dirty) {   // changes made here that never reached the account
        return api('PUT', '/progress', { base: m.rev, doc: local }).then(function (k) { if (!k.ok) return; var c = writeLocal(k.doc); setMeta({ key: key, rev: k.rev, dirty: false }); announce(c); });
      }
      var c = writeLocal(j.doc); setMeta({ key: key, rev: j.rev, dirty: false }); announce(c);   // another account's copy is replaced, never mixed in
    }).catch(function () {});
  }

  // ---------- the header ----------
  function header() {
    all('[data-pf-header] a').forEach(function (a) {
      var t = a.textContent.trim();
      if (t === 'Log in' || t === 'My learning') {
        if (!ACC.user) { a.href = signinUrl(); if (t === 'My learning') { var n = a.lastChild; if (n && n.nodeType === 3) n.nodeValue = 'Log in'; else if (!a.children.length) a.textContent = 'Log in'; } return; }
        if (a.closest('.pf-panel')) { a.textContent = 'My progress'; a.href = '/practice/progress/'; var o = document.createElement('a'); o.href = '#'; o.textContent = 'Sign out'; o.setAttribute('data-acc-signout', ''); a.parentNode.insertBefore(o, a.nextSibling); return; }
        var b = document.createElement('button'); b.type = 'button'; b.className = 'pf-me pf-hx'; b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
        var name = ACC.user.name || ACC.user.email;
        b.innerHTML = '<i aria-hidden="true">' + esc(name.trim().charAt(0).toUpperCase() || '?') + '</i><span>' + esc(name.split(' ')[0].slice(0, 16)) + '</span>';
        b.setAttribute('aria-label', 'Your account: ' + name);
        a.parentNode.replaceChild(b, a);
      }
    });
    if (!ACC.user) return;
    all('[data-pf-header] .pf-start').forEach(function (s) { s.textContent = 'Simulator'; });
  }
  function closeMenus() { all('.pf-me-menu').forEach(function (m) { m.remove(); }); all('.pf-me').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); }); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.pf-me');
    if (b && !e.target.closest('.pf-me-menu')) {
      var open = b.getAttribute('aria-expanded') === 'true'; closeMenus(); if (open) return;
      var m = document.createElement('div'); m.className = 'pf-me-menu'; m.setAttribute('role', 'menu');
      m.innerHTML = '<span>' + esc(ACC.user.email) + '</span><a role="menuitem" href="/practice/progress/">My progress</a><a role="menuitem" href="/courses/">My courses</a><button role="menuitem" type="button" data-acc-signout>Sign out</button>';
      b.appendChild(m); b.setAttribute('aria-expanded', 'true'); return;
    }
    var so = e.target.closest && e.target.closest('[data-acc-signout]');
    if (so) { e.preventDefault(); signOut(); return; }
    if (!e.target.closest || !e.target.closest('.pf-me-menu')) closeMenus();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenus(); });
  function signOut() {
    push(true);
    api('POST', '/signout', {}).then(function () { if (ls) clearLocal(); location.href = '/'; }, function () { location.href = '/'; });
  }

  // ---------- guests: the simulator and practice need an account; lessons are free to read ----------
  function gate() {
    if (ACC.user || $('#pf-gate')) return;
    var p = location.pathname, sim = /^\/simulator(\/|$)/.test(p), prac = /^\/practice(\/|$)/.test(p);
    if (!sim && !prac) return;
    var g = document.createElement('div'); g.id = 'pf-gate'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-labelledby', 'pf-gate-h');
    g.innerHTML = '<div class="acc-gate-card"><h2 id="pf-gate-h">' + (sim ? 'Sign in to use the simulator' : 'Sign in to practice') + '</h2>' +
      '<p class="acc-note">' + (sim ? 'Build and run your code, and keep it on every device.' : 'Solve problems, keep your streak and track your progress on every device.') + ' It is free. Lessons can be read without an account.</p>' +
      '<div class="acc-btns"><a class="acc-btn" href="' + esc(signinUrl()) + '">Sign in</a><a class="acc-btn ghost" href="' + esc(signinUrl() + '&mode=signup') + '">Create a free account</a><a class="acc-link" href="/courses/">Read the lessons</a></div></div>';
    document.body.appendChild(g);
    var f = g.querySelector('a'); if (f) f.focus();
    document.addEventListener('keydown', function (e) { if (e.key === 'Tab' && $('#pf-gate')) { var a = all('#pf-gate a'); if (!a.length) return; var i = a.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); a[a.length - 1].focus(); } else if (!e.shiftKey && i === a.length - 1) { e.preventDefault(); a[0].focus(); } } });
  }
  // "Mark as done" on a lesson: saved progress needs an account
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-markdone]');
    if (!t || !ACC.on || ACC.user) return;
    e.preventDefault(); e.stopImmediatePropagation();
    showMsgToast('Sign in to save your progress. ', signinUrl());
  }, true);
  function showMsgToast(msg, href) {
    var t = $('#pf-toast'); if (!t) { t = document.createElement('div'); t.id = 'pf-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = esc(msg) + '<a href="' + esc(href) + '" style="color:inherit;font-weight:700">Sign in</a>'; t.className = 'show'; t.style.pointerEvents = 'auto';
    clearTimeout(showMsgToast.t); showMsgToast.t = setTimeout(function () { t.className = ''; t.style.pointerEvents = ''; }, 4000);
  }

  // ---------- the sign-in page ----------
  function signinPage() {
    var card = $('#pf-signin'); if (!card) return;
    var q = new URLSearchParams(location.search), next = q.get('next') || '/';
    if (!/^\/(?![\/\\])/.test(next)) next = '/';
    var msg = $('[data-acc-msg]', card), step = 'start', flow = null, email = '';
    var say = function (t, good) { msg.textContent = t || ''; msg.hidden = !t; msg.className = 'acc-msg' + (good ? ' ok' : ''); };
    var show = function (s) { step = s; all('[data-step]', card).forEach(function (x) { x.hidden = x.getAttribute('data-step') !== s; }); $('[data-acc-sub]', card).hidden = s !== 'start'; };
    // Google only (the decision of 15 Dec 2026) when the email codes are off: one button, no email form and no tabs
    var gOnly = !!ACC.google && !ACC.mail;
    var tab = function (t) {
      all('[data-tab]', card).forEach(function (b) { b.setAttribute('aria-selected', b.getAttribute('data-tab') === t ? 'true' : 'false'); });
      $('[data-acc-tabs]', card).hidden = gOnly;
      $('[data-form="signin"]', card).hidden = t !== 'signin' || gOnly;
      $('[data-form="signup"]', card).hidden = t !== 'signup' || !ACC.mail;
      $('[data-acc-nomail]', card).hidden = t !== 'signup' || !!ACC.mail || gOnly;
      $('[data-acc-title]', card).textContent = t === 'signup' ? 'Create your free account' : 'Sign in to PinForge';
      if (gOnly) $('[data-acc-sub]', card).textContent = t === 'signup' ? 'It is free: continue with Google and your PinForge account is made for you.' : 'Use the simulator, solve practice problems and keep your progress on every device.';
      say('');
    };
    var g = $('[data-acc-google]', card); g.href = API + '/google/start?next=' + encodeURIComponent(next);
    g.hidden = !ACC.google; $('[data-acc-or]', card).hidden = !ACC.google || gOnly;
    if (q.get('error') === 'google') say('Signing in with Google did not work. Try again' + (gOnly ? '.' : ', or use your email.'));
    if (q.get('error') === 'disabled') say('This account is switched off. Write to us if you think this is a mistake.');
    if (ACC.user) { $('[data-acc-me]', card).textContent = ACC.user.email; $('[data-acc-next]', card).href = next; $('[data-acc-title]', card).textContent = 'You are signed in'; $('[data-acc-sub]', card).hidden = true; show('done'); return; }
    if (!ACC.on) { say('Accounts are not switched on yet. Everything on the site works without signing in for now.'); all('form button, form input', card).forEach(function (x) { x.disabled = true; }); }
    tab(q.get('mode') === 'signup' ? 'signup' : 'signin'); show('start');
    card.addEventListener('click', function (e) {
      var t = e.target.closest('[data-tab]'); if (t) { tab(t.getAttribute('data-tab')); return; }
      var go = e.target.closest('[data-go]'); if (!go) return;
      var w = go.getAttribute('data-go');
      if (w === 'start') { say(''); show('start'); }
      if (w === 'forgot') { say(''); var f = $('[data-form="forgot"]', card); f.email.value = $('[data-form="signin"]', card).email.value; show('forgot'); f.email.focus(); }
      if (w === 'signout') signOut();
      if (w === 'resend' && flow) { send(flow.again, flow.again === '/signup' ? flow.body : { email: email }, go, function () { say('We sent a new code.', true); }); }
    });
    function busy(btn, on) { if (btn) btn.disabled = on; }
    function send(path, body, btn, done) {
      busy(btn, true);
      api('POST', path, body).then(function (j) { busy(btn, false); if (!j.ok) { if (j.exists && path === '/signup') { tab('signin'); var si = $('[data-form="signin"]', card); si.email.value = body.email; } say(j.error || 'Something went wrong. Try again.'); return; } done(j); },
        function () { busy(btn, false); say('No connection to the server. Try again.'); });
    }
    function codeStep(kind, body) {
      flow = { kind: kind, again: kind === 'signup' ? '/signup' : '/reset/start', body: body }; email = body.email;
      var f = $('[data-form="code"]', card); f.reset(); $('[data-acc-to]', card).textContent = email;
      $('[data-newpass]', card).hidden = kind !== 'reset';
      $('[data-acc-title]', card).textContent = kind === 'signup' ? 'Confirm your email' : 'Choose a new password';
      say(''); show('code'); f.code.focus();
    }
    var done = function () { location.href = next; };
    $('[data-form="signin"]', card).addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target;
      if (!f.email.value.trim() || !f.password.value) return say('Type your email and your password.');
      send('/signin', { email: f.email.value.trim(), password: f.password.value }, f.querySelector('[type=submit]'), done);
    });
    $('[data-form="signup"]', card).addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target, b = { name: f.name.value.trim(), email: f.email.value.trim(), password: f.password.value };
      send('/signup', b, f.querySelector('[type=submit]'), function () { codeStep('signup', b); });
    });
    $('[data-form="forgot"]', card).addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target, b = { email: f.email.value.trim() };
      send('/reset/start', b, f.querySelector('[type=submit]'), function () { codeStep('reset', b); });
    });
    $('[data-form="code"]', card).addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target, code = f.code.value.replace(/\s/g, '');
      if (!/^\d{6}$/.test(code)) return say('The code has 6 digits.');
      if (flow.kind === 'signup') send('/verify', { email: email, code: code }, f.querySelector('[type=submit]'), done);
      else send('/reset/finish', { email: email, code: code, password: f.password.value }, f.querySelector('[type=submit]'), done);
    });
  }

  // ---------- start ----------
  function start() {
    var go = function (j) {
      ACC.ready = true; ACC.on = !!(j && j.ok && j.on !== false); ACC.user = j && j.ok ? j.user : null; ACC.google = !!(j && j.google); ACC.mail = !!(j && j.email);
      if (ACC.user && !ACC.user.key) ACC.user.key = ACC.user.email.toLowerCase();
      if (ACC.on) { header(); gate(); }
      signinPage();
      if (ACC.user) sync();
      try { window.dispatchEvent(new CustomEvent('pf-account', { detail: { user: ACC.user, on: ACC.on } })); } catch (e) {}
    };
    fetch(API + '/me', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(go, function () { go(null); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
