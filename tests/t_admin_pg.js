// tests/t_admin.js again, against a real PostgreSQL (the same database software as Neon), started for the test and deleted after it.
// Needs:  npm i --no-save embedded-postgres   (skipped, and counted as passed, when it is not installed)
const path = require('path'), os = require('os'), fs = require('fs'), cp = require('child_process');
let EP; try { EP = require('embedded-postgres').default || require('embedded-postgres'); } catch (e) { console.log('PASS admin (postgres): skipped, embedded-postgres is not installed'); process.exit(0); }
(async () => {
  const dir = path.join(os.tmpdir(), 'pf-pg-' + process.pid + '-' + Date.now()), port = 5500 + Math.floor(Math.random() * 400);
  const pg = new EP({ databaseDir: dir, user: 'pf', password: 'pf-test-pw', port, persistent: false, onLog: () => {}, onError: () => {} });
  let code = 1;
  try {
    await pg.initialise(); await pg.start(); await pg.createDatabase('pinforge');
    const url = `postgres://pf:pf-test-pw@127.0.0.1:${port}/pinforge`;
    // the store itself: documents in, out, listed in order, deleted
    const store = await require('../admin/store.js').open({ DATABASE_URL: url });
    await store.put('t', 'b', { n: 2, s: 'two' }); await store.put('t', 'a', { n: 1, nested: { x: [1, 2] } }); await store.put('t', 'a', { n: 11 });
    const l = await store.list('t'), g = await store.get('t', 'a'); await store.del('t', 'b');
    const ok1 = l.length === 2 && l[0].id === 'a' && g.n === 11 && (await store.get('t', 'b')) === null && (await store.get('t', 'zz')) === null;
    console.log((ok1 ? 'PASS' : 'FAIL') + ' admin (postgres): the store saves, replaces, lists in order and deletes documents');
    await store.del('t', 'a'); await store.close();
    const r = cp.spawnSync('node', [path.join(__dirname, 't_admin.js')], { env: Object.assign({}, process.env, { DATABASE_URL: url }), encoding: 'utf8', timeout: 300000 });
    process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
    // a second start with the same database keeps everything (what a Render redeploy does)
    const s2 = await require('../admin/store.js').open({ DATABASE_URL: url });
    const users = await s2.list('user'), arts = await s2.list('article');
    const ok2 = users.some(u => u.id === 'owner@example.com' && u.data.pass) && arts.some(a => a.id === 'lpc1768-1-3' && a.data.status === 'published');
    console.log((ok2 ? 'PASS' : 'FAIL') + ' admin (postgres): after the server stops, the database still has the team and the published lesson');
    await s2.close();
    code = r.status === 0 && ok1 && ok2 ? 0 : 1;
  } catch (e) { console.log('FAIL admin (postgres): ' + (e.stack || e)); }
  finally { try { await pg.stop(); } catch (e) {} fs.rmSync(dir, { recursive: true, force: true }); }
  process.exit(code);
})();
