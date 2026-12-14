'use strict';
/* The public website as the admin has it: after each change to a course, an article or a Community flag, the pages are made again from
   the database into a fresh folder (tools/build-site.js), and the server switches to it in one step. Until the first render is done,
   and for files the site builder does not make (the simulator itself), the server uses public/ as before. */
const fs = require('fs'), path = require('path'), os = require('os');
const BS = require('../tools/build-site.js');
const STATIC = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'courses.json'), 'utf8'));

class LiveSite {
  constructor(store) { this.store = store; this.dir = null; this.timer = null; this.busy = false; this.again = false; this.n = 0; this.base = path.join(os.tmpdir(), 'pinforge-live-' + process.pid); this.renderedAt = 0; this.lastError = null; }
  cleanup() { try { fs.rmSync(this.base, { recursive: true, force: true }); } catch (e) {} }   // when the server stops
  schedule(ms = 800) { clearTimeout(this.timer); this.timer = setTimeout(() => this.render(), ms); }
  async data() {
    const courses = (await this.store.list('course')).map(r => r.data).sort((a, b) => (a.order || 0) - (b.order || 0)).map(c => { const x = Object.assign({}, c); delete x.order; delete x.updated; delete x.updatedBy; return x; });
    const articles = {};
    for (const { id, data: a } of await this.store.list('article')) if (a.status === 'published') articles[id] = BS.articleData(a.sections || {}, { video: a.video, circuit: a.circuit, baud: a.baud });
    const exflags = {};
    for (const { id, data } of await this.store.list('project')) exflags[id] = { hidden: !!data.hidden, featured: !!data.featured };
    return { data: { tabs: STATIC.tabs, shortLabs: STATIC.shortLabs, courses }, articles, exflags };
  }
  async render() {
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try {
      const d = await this.data(), out = path.join(this.base, 'v' + (++this.n));
      fs.rmSync(out, { recursive: true, force: true });
      BS.renderSite({ data: d.data, articles: d.articles, exflags: d.exflags, out });
      const old = this.dir; this.dir = out; this.renderedAt = Date.now(); this.lastError = null;
      if (old) setTimeout(() => fs.rm(old, { recursive: true, force: true }, () => {}), 60000).unref();
    } catch (e) { this.lastError = e.message; console.error('site render failed:', e.stack || e.message); }
    finally { this.busy = false; if (this.again) { this.again = false; this.schedule(50); } }
  }
}
module.exports = { LiveSite };
