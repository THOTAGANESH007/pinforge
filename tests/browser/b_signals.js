// Signals ▾ (the user's design, approved 22 Dec 2026): the logic analyzer and the oscilloscopes are parts wired on the circuit; their screens open from
// one Signals drop-down in the bottom panel, in Run and in the debugger. Checks: the menu lists what is on the circuit and opens the screen big;
// the oscilloscope's cards, Freeze / Live, Measure by dragging, the voltages under the pointer; full screen and Esc; Close goes back to the tab
// before; the Logic Analyzer's readings and Fit to screen; the same menu and the same readings in the debugger (Build: Like Run).
// Not part of run-all.sh: it needs Chrome, playwright-core and the ARM toolchain.  node tests/browser/b_signals.js  (screenshots go to /tmp/shots)
const { chromium } = require('playwright-core'); const path = require('path'), cp = require('child_process'); require('fs').mkdirSync('/tmp/shots', { recursive: true });
const PORT = 3600 + Math.floor(Math.random() * 300);
let fails = 0; const ck = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '   got ' + String(x).slice(0, 300))); if (!c) fails++; };
(async () => {
  const srv = cp.spawn('node', ['server.js'], { cwd: path.join(__dirname, '../..'), env: { ...process.env, PORT: String(PORT), PF_OPEN_COMPILE: '1', PF_ADMIN: 'off' }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1500));
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(`http://localhost:${PORT}/simulator/`); await pg.waitForTimeout(800);
    await pg.evaluate(() => loadExample(EXS.findIndex(e => e.id == 'scope_demo'))); await pg.waitForTimeout(300);
    ck('the scope part is on the circuit, wired to four pins', await pg.evaluate(() => part('osc1').type == 'dso' && wires.filter(w => /^osc1:CH/.test(w[0])).length == 4));
    await pg.click('#bRun'); await pg.waitForFunction(() => run && simT > 0.6, null, { timeout: 60000 });
    // the menu
    ck('Run: the Signals button is in the bottom panel, no separate signal tabs', await pg.isVisible('#sgBtn') && !(await pg.$('#dtabs [data-d=logic],#dtabs [data-d=scope]')));
    await pg.click('#sgBtn'); await pg.waitForTimeout(250);
    const items = await pg.evaluate(() => [...document.querySelectorAll('#sgMenu button')].map(x => x.querySelector('b').textContent + ' | ' + x.querySelector('.s').textContent));
    ck('the menu: Logic Analyzer, Oscilloscope · osc1 with its probes, CRO not on the circuit', items.length == 3 && /^Logic Analyzer \| \d+ pins your program uses$/.test(items[0]) && items[1] == 'Oscilloscope · osc1 | Probes on PA0, PA6, PA9, PB0' && /^CRO \| Not on the circuit yet/.test(items[2]), JSON.stringify(items));
    const mr = await pg.evaluate(() => { const m = $('sgMenu').getBoundingClientRect(), b = $('sgBtn').getBoundingClientRect(); return { above: m.bottom <= b.top + 1, inside: m.top >= 0 && m.right <= innerWidth } });
    ck('the menu opens above the button, inside the window', mr.above && mr.inside, JSON.stringify(mr));
    await pg.keyboard.press('Escape'); ck('Esc closes the menu', await pg.evaluate(() => $('sgMenu').hidden));
    await pg.click('#sgBtn'); await pg.click('#sgMenu button[data-sgk=dso]'); await pg.waitForTimeout(700);
    const big = await pg.evaluate(() => ({ tab: dockT, h: $('dock').getBoundingClientRect().height, vh: innerHeight, cards: [...document.querySelectorAll('#scCards .scc[data-ch]')].map(c => c.querySelector('.big').textContent) }));
    // channel 4 is a software toggle: its edges jitter by the interrupt latency (a read of an APB register can hold an interrupt off for up to 22 cycles, as on a real LPC1768)
    ck('the oscilloscope opens big (more than half the window) with a card per channel and its reading', big.tab == 'scope' && big.h > big.vh * 0.55 && big.cards[0] == '1.000 kHz' && big.cards[1] == '2.500 kHz' && /baud$/.test(big.cards[2]) && /^(500\.\d\d|499\.9\d) Hz$/.test(big.cards[3]), JSON.stringify(big));
    await pg.screenshot({ path: '/tmp/shots/signals-run-scope.png' });
    // Freeze and Live
    await pg.click('#scFrz'); const f0 = await pg.evaluate(() => scFrame(part('osc1')).t0); await pg.waitForTimeout(600);
    ck('Freeze holds the picture while the program runs', await pg.evaluate(t => scState(part('osc1')).hold && scFrame(part('osc1')).t0 === t && simT > 0, f0));
    await pg.click('#scLive'); ck('Live runs it again', await pg.evaluate(() => !scState(part('osc1')).hold));
    // Measure by dragging
    await pg.click('#p-scope [data-b=meas]'); const bx = await pg.locator('#scope').boundingBox();
    await pg.mouse.move(bx.x + bx.width * 0.3, bx.y + 150); await pg.mouse.down(); await pg.mouse.move(bx.x + bx.width * 0.5, bx.y + 150, { steps: 6 }); await pg.mouse.up(); await pg.waitForTimeout(200);
    const ab = await pg.evaluate(() => { const a = part('osc1').attrs; return { x1: +a.x1, x2: +a.x2 } });
    ck('Measure: a drag across the screen places A and B (about two squares apart)', Math.abs(ab.x2 - ab.x1 - 2) < 0.4, JSON.stringify(ab));
    await pg.click('#p-scope [data-b=meas]');
    await pg.mouse.move(bx.x + bx.width * 0.6, bx.y + 200); await pg.waitForTimeout(150);
    ck('pointing at the screen shows the voltages there', await pg.evaluate(() => !!scHover));
    // full screen, Esc, Close
    await pg.click('#p-scope [data-sgfull]'); await pg.waitForTimeout(300);
    const fs = await pg.evaluate(() => { const r = $('dock').getBoundingClientRect(); return { full: $('dock').classList.contains('full'), w: r.width, h: r.height } });
    ck('full screen fills the window', fs.full && fs.w >= 1439 && fs.h >= 899, JSON.stringify(fs));
    await pg.mouse.move(5, 5); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
    ck('Esc leaves full screen', await pg.evaluate(() => !$('dock').classList.contains('full')));
    await pg.click('#p-scope [data-sgx]'); await pg.waitForTimeout(200);
    ck('Close goes back to the tab that was open before (Serial Monitor)', await pg.evaluate(() => dockT == 'serial'));
    // the Logic Analyzer
    await pg.click('#sgBtn'); await pg.click('#sgMenu button[data-sgk=la]'); await pg.waitForTimeout(700);
    const la = await pg.evaluate(() => { const r = n => { const c = laChannels().find(c => c.pin == n); return laRead(c, c.ser(), simNow() - 0.05, simNow()) }; return { tab: dockT, win: laWin, pa0: r('PA0'), pa9: r('PA9') } });
    ck('Logic Analyzer: fits 10 ms on first open; PA0 reads 1.00 kHz, high 25 %; PA9 the letter U', la.tab == 'logic' && la.win === 0.01 && la.pa0.b == '1.00 kHz' && la.pa0.s == 'high 25 % of the time' && /'U'/.test(la.pa9.b), JSON.stringify(la));
    await pg.screenshot({ path: '/tmp/shots/signals-run-la.png' });
    // the debugger: same menu, same readings with Like Run
    await pg.click('#bStop'); await pg.waitForTimeout(300);
    await pg.click('#bDebug'); await pg.waitForFunction(() => DBG.on && DBG.paused && FW.dbg, null, { timeout: 60000 });
    await pg.click('.dm[data-m="debug"]'); await pg.click('.dmd .dmi:has-text("Like Run (-Os)")'); await pg.waitForFunction(() => DBG.on && DBG.paused && FW.opt === 'Os', null, { timeout: 60000 });
    await pg.keyboard.press('F5'); await pg.waitForFunction(() => simT > 0.5, null, { timeout: 60000 });
    ck('Debug: the Signals button is there too', await pg.isVisible('#sgBtn'));
    await pg.click('#sgBtn'); await pg.waitForTimeout(200);
    ck('Debug: the menu says the same menu is in the simulator', /same menu is in the simulator/.test(await pg.textContent('#sgMenu')));
    await pg.click('#sgMenu button[data-sgk=dso]'); await pg.waitForTimeout(700);
    const dbgCards = await pg.evaluate(() => [...document.querySelectorAll('#scCards .scc[data-ch]')].map(c => c.querySelector('.big').textContent));
    ck('Debug (Like Run): the cards read what Run read', dbgCards[0] == '1.000 kHz' && dbgCards[1] == '2.500 kHz' && /baud$/.test(dbgCards[2]), JSON.stringify(dbgCards));
    await pg.screenshot({ path: '/tmp/shots/signals-debug-scope.png' });
    await pg.click('#dbStop'); await pg.waitForFunction(() => !DBG.on, null, { timeout: 20000 }); await pg.waitForTimeout(200);
    ck('Stop debugging: the oscilloscope screen stays open', await pg.evaluate(() => dockT == 'scope'));
    ck('no page errors', !errs.length, errs);
  } catch (e) { ck('no crash', false, e.stack); }
  finally { await b.close(); srv.kill(); }
  console.log(fails ? `FAIL b_signals: ${fails}` : 'PASS all signal-screen checks'); process.exit(fails ? 1 : 0);
})();
