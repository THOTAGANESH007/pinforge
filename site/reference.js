/* The Reference pages: the search box filters the side list (and the cards on /reference/) as you type. */
(function () {
  'use strict';
  var q = document.querySelector('[data-rfq]'); if (!q) return;
  var items = Array.prototype.slice.call(document.querySelectorAll('[data-rfi]'));
  function apply() {
    var w = q.value.toLowerCase().split(/\s+/).filter(Boolean), any = false;
    items.forEach(function (a) { var ok = w.every(function (x) { return a.getAttribute('data-rfi').indexOf(x) >= 0; }); a.hidden = !ok; if (ok) any = true; });
    Array.prototype.forEach.call(document.querySelectorAll('.rf-side details'), function (d) {
      var vis = d.querySelectorAll('a:not([hidden])').length; d.hidden = !vis; if (w.length && vis) d.open = true;
    });
    Array.prototype.forEach.call(document.querySelectorAll('.rf-index h2'), function (h) {
      var g = h.nextElementSibling; if (!g) return; var vis = g.querySelectorAll('a:not([hidden])').length; h.hidden = g.hidden = !vis;
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-rfnone]'), function (n) { n.hidden = any; });
  }
  q.addEventListener('input', apply);
  var side = document.querySelector('.rf-side'), cur = side && side.querySelector('a[aria-current="page"]');   // the side list scrolls to the open page, the page itself does not move
  if (cur && side.scrollHeight > side.clientHeight) side.scrollTop = Math.max(0, cur.offsetTop - side.clientHeight / 2);
}());
