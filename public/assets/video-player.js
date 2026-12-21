/* PinForge protected video player (site/video-player.js), for <div class="pfv" data-pfv="<video id>"></div>.
   The server (admin/video.js) gives a signed-in student a pass; the video comes in locked 4-second pieces whose keys arrive scrambled
   with the pass's secret, and this player unscrambles them in memory. The picture shows the student's email, moving, and the player
   stops if that mark is taken away. There is no download button, no right-click menu and no picture-in-picture. */
(function () {
  'use strict';
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function fmt(t) { t = Math.max(0, Math.floor(t || 0)); var m = Math.floor(t / 60), s = t % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  var ICON = {
    play: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
    vol: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
    mute: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    full: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="30" height="30"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'
  };

  function setup(box) {
    var id = box.getAttribute('data-pfv'), pass = null, hls = null, masks = {}, stopped = false, resumeAt = 0, guardTimer = 0, markTimer = 0, idleTimer = 0;
    box.innerHTML = '';
    var stage = el('div', 'pfv-stage'), video = el('video', 'pfv-video');
    video.setAttribute('playsinline', ''); video.setAttribute('disablepictureinpicture', ''); video.setAttribute('controlslist', 'nodownload noplaybackrate noremoteplayback');
    video.disablePictureInPicture = true; video.preload = 'none';
    var mark = el('div', 'pfv-mark'), corner = el('div', 'pfv-corner');
    var big = el('button', 'pfv-big', ICON.play); big.type = 'button'; big.setAttribute('aria-label', 'Play');
    var msg = el('div', 'pfv-msg'); msg.hidden = true;
    var bar = el('div', 'pfv-bar');
    var bPlay = el('button', 'pfv-btn', ICON.play); bPlay.type = 'button'; bPlay.setAttribute('aria-label', 'Play');
    var time = el('span', 'pfv-time', '0:00 / 0:00');
    var seek = el('input', 'pfv-seek'); seek.type = 'range'; seek.min = 0; seek.max = 1000; seek.value = 0; seek.setAttribute('aria-label', 'Seek');
    var bVol = el('button', 'pfv-btn', ICON.vol); bVol.type = 'button'; bVol.setAttribute('aria-label', 'Mute');
    var vol = el('input', 'pfv-vol'); vol.type = 'range'; vol.min = 0; vol.max = 100; vol.value = 100; vol.setAttribute('aria-label', 'Volume');
    var speed = el('button', 'pfv-btn pfv-speed', '1x'); speed.type = 'button'; speed.setAttribute('aria-label', 'Speed');
    var bFull = el('button', 'pfv-btn', ICON.full); bFull.type = 'button'; bFull.setAttribute('aria-label', 'Full screen');
    bar.append(bPlay, time, seek, bVol, vol, speed, bFull);
    stage.append(video, mark, corner, big, msg, bar); box.append(stage);
    stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    stage.addEventListener('dragstart', function (e) { e.preventDefault(); });

    function say(html, btn, act) {
      msg.innerHTML = '<div class="pfv-msg-in">' + ICON.lock + '<p>' + html + '</p></div>';
      if (btn) { var a = el(act && act.href ? 'a' : 'button', 'pfv-msg-btn', btn); if (act.href) a.href = act.href; else { a.type = 'button'; a.onclick = act.click; } msg.firstChild.append(a); }
      msg.hidden = false; big.hidden = true;
    }
    function quiet() { msg.hidden = true; }

    // ---------- the pass ----------
    function getPass() {
      return fetch('/api/video/' + encodeURIComponent(id) + '/pass', { method: 'POST', credentials: 'same-origin', headers: { 'X-PF': '1' } })
        .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'The video could not start.' }; }).then(function (j) { j.status = r.status; return j; }); });
    }
    function denied(j) {
      if (j.signin || j.status === 401) return say('Sign in to watch this video.', 'Sign in', { href: '/signin/?next=' + encodeURIComponent(location.pathname) });
      say(j.error || 'The video could not start.', 'Try again', { click: function () { quiet(); start(video.currentTime); } });
    }
    // the masks that unscramble the keys: HMAC-SHA256(pass secret, "k:<n>"), first 16 bytes
    function maskFor(i) {
      if (masks[i]) return masks[i];
      masks[i] = crypto.subtle.sign('HMAC', pass.hkey, new TextEncoder().encode('k:' + i)).then(function (s) { return new Uint8Array(s, 0, 16); });
      return masks[i];
    }
    function loaderClass() {
      var Base = Hls.DefaultConfig.loader;
      return class extends Base {
        load(context, config, callbacks) {
          var m = /\/k\/(\d+)$/.exec(String(context.url).split('?')[0]);
          if (m) {
            var ok = callbacks.onSuccess, n = +m[1];
            callbacks = Object.assign({}, callbacks, { onSuccess: function (resp, stats, ctx, net) {
              var raw = new Uint8Array(resp.data);
              maskFor(n).then(function (k) { var out = new Uint8Array(16); for (var j = 0; j < 16; j++) out[j] = raw[j] ^ k[j]; resp.data = out.buffer; ok(resp, stats, ctx, net); });
            } });
          }
          super.load(context, config, callbacks);
        }
      };
    }
    function start(at) {
      if (!window.Hls || !Hls.isSupported() || !window.crypto || !crypto.subtle) return say('This browser can\'t play protected videos. Use a recent Chrome, Edge, Firefox or Safari.');
      stopped = false; resumeAt = at || 0;
      return getPass().then(function (j) {
        if (!j.ok) { denied(j); return; }
        return crypto.subtle.importKey('raw', Uint8Array.from(atob(j.sec), function (c) { return c.charCodeAt(0); }), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']).then(function (hk) {
          pass = j; pass.hkey = hk; masks = {}; delete j.sec;
          mark.textContent = j.mark; corner.textContent = j.mark;
          if (hls) hls.destroy();
          // a small buffer ahead (the server hands out keys only a little faster than watching), and patient retries for a key that is not ready yet
          var keyPolicy = { default: { maxTimeToFirstByteMs: 8000, maxLoadTimeMs: 20000, timeoutRetry: { maxNumRetry: 2, retryDelayMs: 0, maxRetryDelayMs: 0 },
            errorRetry: { maxNumRetry: 6, retryDelayMs: 2000, maxRetryDelayMs: 8000, backoff: 'linear', shouldRetry: function (pol, cnt, tmo, st) { return !st || st.code === 429 || st.code >= 500 ? cnt < pol.maxNumRetry : false; } } } };
          hls = new Hls({ loader: loaderClass(), maxBufferLength: 16, maxMaxBufferLength: 24, backBufferLength: 30, startPosition: resumeAt || -1, enableWorker: true, keyLoadPolicy: keyPolicy });
          hls.on(Hls.Events.ERROR, onError);
          hls.loadSource(j.playlist); hls.attachMedia(video);
          guard(); moveMark();
          return true;
        });
      }).catch(function () { say('The video could not start. Check your connection.', 'Try again', { click: function () { quiet(); start(resumeAt); } }); });
    }
    // a fatal error: ask the server why (another screen, an expired link, too fast, signed out) and do the right thing
    function onError(ev, data) {
      if (!data.fatal || stopped) return;
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR) { hls.recoverMediaError(); return; }
      var at = video.currentTime;
      fetch(pass.playlist, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
        if (r.ok) { hls.startLoad(at); return; }
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.status === 410) { start(at); return; }   // the link expired while paused: a new one, same place
          stop(); j.status = r.status;
          if (r.status === 409) return say(j.error || 'This video started playing on another screen with your account.', 'Watch here', { click: function () { quiet(); start(at); } });
          denied(j);
        });
      }).catch(function () { setTimeout(function () { if (!stopped) hls.startLoad(at); }, 3000); });
    }
    function stop() { stopped = true; try { video.pause(); } catch (e) {} if (hls) { hls.stopLoad(); } }
    // while playing, a ping every 8 s: another screen with this account, or a signed-out session, stops this one even with a full buffer
    var pingTimer = setInterval(function () {
      if (!pass || stopped || video.paused) return;
      fetch(pass.playlist.replace('index.m3u8', 'ping'), { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
        if (r.ok || stopped) return;
        return r.json().catch(function () { return {}; }).then(function (j) {
          var at = video.currentTime;
          if (r.status === 410) { start(at).then(function (ok) { if (ok) video.play().catch(function () {}); }); return; }
          stop(); j.status = r.status;
          if (r.status === 409) return say(j.error || 'This video started playing on another screen with your account.', 'Watch here', { click: function () { quiet(); start(at); } });
          denied(j);
        });
      }).catch(function () {});
    }, 8000);

    // ---------- the watermark: it moves, and the video stops if it is hidden or removed ----------
    function moveMark() {
      clearTimeout(markTimer);
      var w = stage.clientWidth, h = stage.clientHeight, mw = mark.offsetWidth || 200, mh = mark.offsetHeight || 20;
      mark.style.left = Math.round(Math.random() * Math.max(0, w - mw - 24) + 12) + 'px';
      mark.style.top = Math.round(Math.random() * Math.max(0, h - mh - 70) + 12) + 'px';
      markTimer = setTimeout(moveMark, 4000 + Math.random() * 3000);
    }
    function intact() {
      if (!pass) return true;
      if (!stage.contains(mark) || !stage.contains(corner) || !box.contains(stage)) return false;
      if (mark.textContent !== pass.mark || corner.textContent !== pass.mark) return false;
      for (var k = 0, l = [mark, corner]; k < l.length; k++) {
        var cs = getComputedStyle(l[k]);
        if (cs.display === 'none' || cs.visibility !== 'visible' || +cs.opacity < 0.2 || parseFloat(cs.fontSize) < 10) return false;
        var r = l[k].getBoundingClientRect(), s = stage.getBoundingClientRect();
        if (r.width < 20 || r.height < 8 || r.right < s.left || r.left > s.right || r.bottom < s.top || r.top > s.bottom) return false;
      }
      var vs = getComputedStyle(stage); if (vs.visibility !== 'visible' || vs.display === 'none') return false;
      return true;
    }
    function check() {
      if (stopped || intact()) return;
      stop(); if (hls) { hls.destroy(); hls = null; }
      try { video.removeAttribute('src'); video.load(); } catch (e) {}
      if (!stage.contains(msg)) stage.append(msg);
      say('The video stopped because its protection was changed. Reload the page to keep watching.', 'Reload', { click: function () { location.reload(); } });
    }
    function guard() {
      clearInterval(guardTimer); guardTimer = setInterval(check, 800);
      if (!stage._pfvObs) { stage._pfvObs = new MutationObserver(function () { setTimeout(check, 0); }); stage._pfvObs.observe(box, { subtree: true, childList: true, attributes: true, characterData: true }); }
    }

    // ---------- controls ----------
    function toggle() {
      if (!pass && !stopped) { big.hidden = true; start(0).then(function (ok) { if (ok) video.play().catch(function () {}); }); return; }
      if (video.paused) video.play().catch(function () {}); else video.pause();
    }
    big.onclick = toggle; bPlay.onclick = toggle;
    video.addEventListener('click', toggle);
    video.addEventListener('dblclick', fullscreen);
    video.addEventListener('play', function () { bPlay.innerHTML = ICON.pause; bPlay.setAttribute('aria-label', 'Pause'); big.hidden = true; stage.classList.add('pfv-playing'); poke(); });
    video.addEventListener('pause', function () { bPlay.innerHTML = ICON.play; bPlay.setAttribute('aria-label', 'Play'); stage.classList.remove('pfv-playing'); stage.classList.remove('pfv-idle'); });
    video.addEventListener('timeupdate', function () { var d = video.duration || (pass && pass.dur) || 0; time.textContent = fmt(video.currentTime) + ' / ' + fmt(d); if (!seek._drag && d) seek.value = Math.round(video.currentTime / d * 1000); });
    seek.addEventListener('input', function () { seek._drag = true; var d = video.duration || 0; time.textContent = fmt(seek.value / 1000 * d) + ' / ' + fmt(d); });
    seek.addEventListener('change', function () { seek._drag = false; var d = video.duration || 0; if (d) video.currentTime = seek.value / 1000 * d; });
    vol.addEventListener('input', function () { video.volume = vol.value / 100; video.muted = vol.value == 0; bVol.innerHTML = video.muted ? ICON.mute : ICON.vol; });
    bVol.onclick = function () { video.muted = !video.muted; bVol.innerHTML = video.muted ? ICON.mute : ICON.vol; };
    var speeds = [1, 1.25, 1.5, 2, 0.75];
    speed.onclick = function () { var i = (speeds.indexOf(video.playbackRate) + 1) % speeds.length; video.playbackRate = speeds[i]; speed.textContent = speeds[i] + 'x'; };
    function fullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else if (stage.requestFullscreen) stage.requestFullscreen().then(moveMark, function () {}); }
    bFull.onclick = fullscreen;
    document.addEventListener('fullscreenchange', function () { setTimeout(moveMark, 200); });
    function poke() { stage.classList.remove('pfv-idle'); clearTimeout(idleTimer); idleTimer = setTimeout(function () { if (!video.paused) stage.classList.add('pfv-idle'); }, 2500); }
    stage.addEventListener('mousemove', poke); stage.addEventListener('touchstart', poke, { passive: true });
    stage.tabIndex = 0;
    stage.addEventListener('keydown', function (e) {
      if (e.target !== stage && e.target !== video) return;
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); video.currentTime = Math.min((video.duration || 0), video.currentTime + 5); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); video.currentTime = Math.max(0, video.currentTime - 5); }
      else if (e.key === 'f') fullscreen(); else if (e.key === 'm') bVol.onclick();
    });
    // nothing is fetched until the student presses play; the page only checks whether they are signed in
    fetch('/api/account/me', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.on && !j.user) say('Sign in to watch this video.', 'Sign in', { href: '/signin/?next=' + encodeURIComponent(location.pathname) });
    }).catch(function () {});
  }

  var boxes = document.querySelectorAll('[data-pfv]');
  for (var b = 0; b < boxes.length; b++) setup(boxes[b]);
})();
