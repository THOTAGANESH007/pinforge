/* the same light or dark choice as the website (localStorage "pf-theme"), set before the page is drawn */
(function () { var t; try { t = localStorage.getItem('pf-theme'); } catch (e) {} if (t !== 'light' && t !== 'dark') t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; document.documentElement.setAttribute('data-pf-theme', t); })();
