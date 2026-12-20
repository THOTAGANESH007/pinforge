'use strict';
/* Copies public/ into a folder whose links all work without the PinForge server: for the claude.ai preview, a static host that serves
   the site under a sub-path (GitHub Pages project sites) or does not map /folder/ to /folder/index.html, or opening the files from disk.
   Every page gets <base href> pointing at the site root, and every site link becomes root-relative with an explicit index.html
   ("/courses/lpc1768/" -> "courses/lpc1768/index.html"), in the HTML and in the scripts. In-page anchors ("#pins") keep their page.
   Building code and "Check my work" need the compile server, so they do not work there; examples and loaded firmware run.
   Usage: node tools/build-preview.js [outDir]    (default: preview/ next to public/; not committed) */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), OUT = path.resolve(process.argv[2] || path.join(ROOT, 'preview'));
const TOP = 'courses|community|reference|simulator|debugger|practice|signin|privacy|solutions|lessons|assets';
// "/courses/x/" -> "courses/x/index.html", "/simulator/?a=1" -> "simulator/index.html?a=1", "/assets/site.css" stays a file
// (solutions/, lessons/ and assets/ hold files, so a "/solutions/" + id prefix stays a prefix)
const fix = u => /^\/(solutions|lessons|assets)\//.test(u) ? u.slice(1) : u.replace(/^\//, '').replace(/(^|\/)(?=[?#]|$)/, '$1index.html');
function rewrite(text, page) {
  // quoted site paths, in markup and in scripts: only the site's own folders, so other strings that start with "/" stay as they are
  text = text.replace(new RegExp(`(["'])\\/((?:${TOP})(?:\\/[^"'\\s]*)?)(?=["'])`, 'g'), (m, q, u) => q + fix('/' + u));
  // the home page link and in-page anchors (markup only)
  text = text.replace(/(\shref=)"\/"/g, '$1"index.html"').replace(/(\shref=)"\/([?#][^"]*)"/g, '$1"index.html$2"');
  text = text.replace(/(\shref=)"(#[^"]+)"/g, (m, a, h) => a + '"' + page + h + '"');
  return text;
}
fs.rmSync(OUT, { recursive: true, force: true });
let pages = 0, files = 0;
(function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f), r = path.relative(PUB, p), o = path.join(OUT, r);
    if (r === 'admin') continue;   // the admin needs the server
    if (fs.statSync(p).isDirectory()) { walk(p); continue; }
    fs.mkdirSync(path.dirname(o), { recursive: true }); files++;
    if (f.endsWith('.html')) {
      const page = r.split(path.sep).join('/'), depth = page.split('/').length - 1;
      let t = rewrite(fs.readFileSync(p, 'utf8'), page);
      if (depth) t = t.replace(/<head>/i, `<head><base href="${'../'.repeat(depth)}">`);
      fs.writeFileSync(o, t); pages++;
    } else if (f.endsWith('.js')) fs.writeFileSync(o, rewrite(fs.readFileSync(p, 'utf8'), ''));
    else fs.copyFileSync(p, o);
  }
})(PUB);
console.log(`preview: ${files} files (${pages} pages) written to ${path.relative(process.cwd(), OUT) || OUT}`);
