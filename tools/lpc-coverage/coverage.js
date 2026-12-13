// LPC1768 register coverage map: every register in NXP's CMSIS header (extract.py) against the simulator.
//   modelled:  the address belongs to a peripheral model, and the register is handled there (a written value reads back, or its offset is
//              decoded in the model's source); "no model" = the whole peripheral is missing (an access is a bus fault in the simulator)
//   tested:    the register name is used by test firmware (tests/fw/lpc), the board-check firmware (tests/hw-validation) or an example
// usage: python3 tools/lpc-coverage/extract.py <lpc17xx.cmsis.driver.library> > /tmp/regs.json && node tools/lpc-coverage/coverage.js /tmp/regs.json
// Writes docs/lpc1768-coverage.md. The source scan is a heuristic: lines marked "?" were checked by hand (see HAND below).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..');
const I = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const { LPC1768 } = new Function(fs.readFileSync(process.env.PF_HTML || path.join(ROOT, 'public/simulator/index.html'), 'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1] + ';return {LPC1768}')();
const host = { gpio() {}, readPin: () => 1, diag() {}, serial() {}, uartTx() {}, analog: () => 0 };
const SRC = { LPC_TIM_TypeDef: 'timer-lpc17', LPC_PWM_TypeDef: 'pwm-lpc17', LPC_UART_TypeDef: 'uart-lpc17', LPC_UART0_TypeDef: 'uart-lpc17', LPC_UART1_TypeDef: 'uart-lpc17',
  LPC_I2C_TypeDef: 'i2c-lpc17', LPC_SSP_TypeDef: 'ssp-lpc17', LPC_ADC_TypeDef: 'adc-lpc17', LPC_DAC_TypeDef: 'dac-lpc17', LPC_RTC_TypeDef: 'rtc-lpc17', LPC_WDT_TypeDef: 'wdt-lpc17',
  LPC_GPDMA_TypeDef: 'gpdma-lpc17', LPC_GPDMACH_TypeDef: 'gpdma-lpc17', LPC_GPIO_TypeDef: 'gpio-lpc17', LPC_GPIOINT_TypeDef: 'gpio-lpc17', LPC_PINCON_TypeDef: 'gpio-lpc17',
  LPC_SPI_TypeDef: 'spi-lpc17', LPC_RIT_TypeDef: 'rit-lpc17' };
const srcOf = t => t === 'LPC_SC_TypeDef' ? 'src/chip/lpc1768.js' : /^(NVIC|SCB|SysTick)_Type$/.test(t) ? 'src/core/cortex-m.js' : SRC[t] ? 'src/peripheral/' + SRC[t] + '.js' : null;
// the parts of the NVIC arrays that exist on this chip: 35 interrupts (2 words of enable / pending bits, 35 priority bytes)
const keep = (inst, r) => inst !== 'NVIC' || !/\[(\d+)\]/.test(r.name) || (/^IP/.test(r.name) ? +r.name.match(/\[(\d+)\]/)[1] < 35 : +r.name.match(/\[(\d+)\]/)[1] < 2);
// names used by test firmware, the board check and the examples
const used = [...fs.readdirSync(path.join(ROOT, 'tests/fw/lpc')).map(f => 'tests/fw/lpc/' + f), 'tests/hw-validation/hw_validate.c',
  ...fs.readdirSync(path.join(ROOT, 'examples-src')).filter(f => /^lpc.*\.c$/.test(f)).map(f => 'examples-src/' + f)]
  .filter(f => f.endsWith('.c')).map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
const usedName = n => new RegExp('(->|\\.)' + n.replace(/\[.*/, '').replace(/^.*\./, '') + '\\b').test(used);

function fresh() {
  const M = new LPC1768(host); M.load(new Uint8Array(fs.readFileSync(path.join(ROOT, 'tests/fw/out/t_idle.bin')))); M.reset();
  M.wr(0x400FC0C4, 4, 0xFFFFFFFF);                                   // every peripheral powered
  M.wr(0x4002C004, 4, 2 << 20);                                      // P0.26 = AOUT (the DAC needs it)
  return M;
}
const owner = (M, a) => M.regions.find(g => a >= g.lo && a < g.hi);
const rows = [];
for (const blk of I) {
  const src = srcOf(blk.type), code = src ? fs.readFileSync(path.join(ROOT, src), 'utf8') : '';
  for (const r of blk.regs.filter(r => keep(blk.inst, r) && !/^RSERVED/.test(r.name))) {   // NXP's header spells one reserved block RSERVED1
    const a = blk.base + r.off, M = fresh(), core = a >= 0xE000E000;
    let model = core || !!owner(M, a), how = '';
    if (model) {
      // 1. a written value reads back
      if (!r.ro) { const mask = r.size == 1 ? 0xFF : r.size == 2 ? 0xFFFF : 0xFFFFFFFF; for (const v of [0x5A5A5A5A & mask, 0xA5A5A5A5 & mask, 1, 2]) { try { M.wr(a, r.size, v); if (M.rd(a, r.size)) { how = 'reads back'; break } } catch (e) { } } }
      // 2. or its offset is decoded in the model's source
      if (!how && code) {
        // compared as an exact value (o==0x14, case 0x14, a==0xE000ED04) or inside a range (o>=0x18&&o<=0x24, a>=0xE000E400&&a<0xE000E460):
        // offsets from the instance base or the module's region start for peripherals, the full address for the core
        const cands = core ? [a] : [...new Set([r.off, a - ((owner(M, a) || {}).lo || 0)].flatMap(o => r.size < 4 ? [o, o & ~3] : [o]))];   // byte / halfword views: decoded with their word
        const num = x => /^0x/i.test(x) ? parseInt(x, 16) : +x, N = '(0x[0-9A-Fa-f]+|\\d+)';
        const exact = [...code.matchAll(new RegExp('(?:\\b(?:o|a|off)\\s*==\\s*|case\\s+)' + N + '\\b', 'g'))].map(m => num(m[1]) >>> 0);
        const ranges = [...code.matchAll(new RegExp('\\b(o|a)\\s*>=\\s*' + N + '\\s*&&\\s*\\1\\s*(<=|<)\\s*' + N, 'g'))].map(m => [num(m[2]) >>> 0, num(m[4]) >>> 0, m[3]]).filter(([lo, hi]) => hi - lo <= 0x100);   // a whole-window dispatch (e.g. the SCS) is not a register
        // or a table keyed by the full address (the core's read-only ID registers: {0xE000ED40: value, ...})
        const keyed = core ? [...code.matchAll(/\b(0x[0-9A-Fa-f]{8})\s*:/g)].map(m => parseInt(m[1], 16) >>> 0) : [];
        if (cands.some(o => exact.includes(o) || keyed.includes(o) || ranges.some(([lo, hi, op]) => o >= lo && (op == '<' ? o < hi : o <= hi)))) how = 'decoded';
      }
      if (!how) model = false;
    }
    rows.push({ blk: blk.inst, type: blk.type, name: r.name, a, ro: r.ro, size: r.size, model, how, nomodel: !core && !owner(M, a), tested: usedName(r.name) });
  }
}
// ---- report
const hx = a => '0x' + a.toString(16).toUpperCase().padStart(8, '0');
const NA0 = { 'LPC_PWM1 CR2': 1, 'LPC_PWM1 CR3': 1 };   // UM10360: PWM1 has two capture inputs only (CR0, CR1); the header lists CR2 / CR3 anyway
const by = {}; rows.filter(r => !NA0[r.blk + ' ' + r.name]).forEach(r => (by[r.blk] = by[r.blk] || []).push(r));
let md = `# LPC1768 register coverage\n\nGenerated by \`tools/lpc-coverage\` from NXP's CMSIS header (LPC17xx.h, core_cm3.h). ${rows.length} registers ` +
  `(byte / halfword views and array entries counted one by one; NVIC arrays cut to the chip's 35 interrupts).\n\n` +
  `* **modelled**: the register is handled by the simulator (a written value reads back, or its offset is decoded in the model)\n` +
  `* **no model**: the peripheral is not simulated at all (an access stops the simulation with a bus fault)\n` +
  `* **missing**: the peripheral is simulated but this register is not handled (reads 0, writes are ignored)\n` +
  `* **in tests**: the register name is used by test firmware, the board check or an example (a heuristic: a name shared by two peripherals counts for both)\n\n` +
  `Every "modelled" register is still to be checked on a board: see tests/hw-validation/BOARD_CHECKLIST.md.\n\n` +
  `| Block | Registers | Modelled | Missing | In tests |\n|---|---|---|---|---|\n`;
let tot = [0, 0, 0, 0], miss = '', none = [];
for (const k in by) {
  const g = by[k], m = g.filter(r => r.model).length, n = g.every(r => r.nomodel), mi = g.filter(r => !r.model && !r.nomodel), t = g.filter(r => r.tested).length;
  tot[0] += g.length; tot[1] += m; tot[2] += mi.length; tot[3] += t;
  md += `| ${k} | ${g.length} | ${n ? 'no model' : m} | ${n ? '' : mi.length || ''} | ${t} |\n`;
  if (n) none.push(k);
  if (mi.length) miss += `* **${k}** (${srcOf(g[0].type) || '?'}): ` + mi.map(r => r.name + ' ' + hx(r.a)).join(', ') + '\n';
}
// checked by hand: registers the header lists that this chip does not have, and registers the scan counts as modelled that are only partly done
const NA = { 'LPC_PWM1 CR2': 1, 'LPC_PWM1 CR3': 1 };
const PARTIAL = {};   // registers handled only in part (none since 13 Dec 2026: ICSR is complete)
md += `| **total** | ${tot[0]} | ${tot[1]} | ${tot[2]} | ${tot[3]} |\n\n## Peripherals with no model\n\n${none.join(', ')}\n\n## Registers missing in simulated peripherals\n\n${miss || 'none\n'}\n## Counted as modelled but only partly done (checked by hand)\n\n` + (Object.entries(PARTIAL).map(([k, v]) => `* **${k}**: ${v}`).join('\n') || 'none') + '\n\nNot on this chip although the header lists them: PWM1 CR2, CR3 (UM10360: PWM1 has CAP1.0 and CAP1.1 only).\n';
if (process.env.PF_HTML) { console.log(md.split('\n## Peripherals')[0].split('\n').filter(l => l.startsWith('|')).join('\n')); process.exit(0) }   // another build: report only
fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'docs/lpc1768-coverage.md'), md);
fs.writeFileSync('/tmp/lpc-coverage-rows.json', JSON.stringify(rows));
console.log(md.split('\n## Registers missing')[0].split('\n').filter(l => l.startsWith('|')).join('\n')); console.log('\n## missing\n' + miss);
