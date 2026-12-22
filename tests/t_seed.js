// The admin's seed and site/courses.json: a course nobody edited in the admin follows the file on every start,
// a course edited in the admin keeps the admin's version, and a start with nothing changed writes nothing.
const fs = require('fs'), os = require('os'), path = require('path');
const STORE = require('../admin/store.js'), SEED = require('../admin/seed.js');
let P = 0, F = 0; const ok = (n, c, d) => { if (c) { P++; console.log('PASS ' + n); } else { F++; console.log('FAIL ' + n + (d !== undefined ? ' -> ' + String(d).slice(0, 300) : '')); } };

(async () => {
  const file = path.join(os.tmpdir(), 'pf-seed-test-' + process.pid + '.json');
  const env = { PF_DATA_FILE: file, ADMIN_EMAIL: 'owner@example.com', PF_CONTENT_SKIP: '' };
  const quiet = () => {};
  const repo = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'courses.json'), 'utf8')).courses;
  const fileOf = slug => repo.find(c => c.slug === slug);
  try {
    let store = await STORE.open(env);
    await SEED.seed(store, env, quiet);
    const first = await store.get('course', 'embedded-c');
    ok('a new database gets every course of the file', (await store.list('course')).length === repo.length, (await store.list('course')).length);
    ok('the C course has its modules', first && first.parts && first.parts.length === fileOf('embedded-c').parts.length);

    // an old copy, as the first seed of an older release left it: no modules, old counts, never edited in the admin
    const old = { slug: 'embedded-c', title: 'Embedded C for microcontrollers', lessons: 28, labs: 10, level: 'Beginner', order: 3 };
    await store.put('course', 'embedded-c', old);
    // a course edited in the admin: its own title, stamped with the editor's email
    const lpc = Object.assign({}, await store.get('course', 'lpc1768'), { title: 'LPC1768, as the admin named it', updated: new Date().toISOString(), updatedBy: 'teacher@example.com' });
    await store.put('course', 'lpc1768', lpc);

    const logs = [];
    await SEED.seed(store, env, m => logs.push(m));
    const ec = await store.get('course', 'embedded-c');
    ok('an old, unedited course is updated from the file', ec.lessons === fileOf('embedded-c').lessons && ec.parts && ec.parts.length === fileOf('embedded-c').parts.length && ec.level === fileOf('embedded-c').level, JSON.stringify({ lessons: ec.lessons, level: ec.level }));
    ok('the update is logged', logs.some(m => /course embedded-c updated/.test(m)), logs.join(' | '));
    const l2 = await store.get('course', 'lpc1768');
    ok('a course edited in the admin keeps the admin\'s version', l2.title === 'LPC1768, as the admin named it' && l2.updatedBy === 'teacher@example.com', l2.title);

    // nothing changed: no course is written again (the store's updated stamp stays as it was)
    const before = JSON.stringify(await store.list('course'));
    const logs2 = [];
    await SEED.seed(store, env, m => logs2.push(m));
    ok('a start with nothing changed rewrites no course', JSON.stringify(await store.list('course')) === before && !logs2.some(m => /course .* updated/.test(m)), logs2.join(' | '));

    // the same value with its keys in another order (as PostgreSQL returns it) counts as unchanged
    const shuffled = {}; for (const k of Object.keys(ec).reverse()) shuffled[k] = ec[k];
    await store.put('course', 'embedded-c', shuffled);
    const logs3 = [];
    await SEED.seed(store, env, m => logs3.push(m));
    ok('key order does not count as a change', !logs3.some(m => /course embedded-c updated/.test(m)), logs3.join(' | '));
  } catch (e) { ok('the seed test ran', false, e.stack || e.message); }
  finally { try { fs.rmSync(file, { force: true }); } catch (e) {} }
  console.log(`\n${P} passed, ${F} failed`);
  process.exit(F ? 1 : 0);
})();
