// STM32F103 (Blue Pill) register and bit check: every register in ST's CMSIS header (extract.py) against the simulator and against the
// reference manual RM0008 Rev 21 (rmparse.py reads the reset value and the access type of every bit from the register diagrams).
// For every register of a block the model simulates it checks, on a fresh chip with every peripheral clock on:
//   reset   the value read after reset equals RM0008's reset value (bits RM0008 calls undefined are not compared)
//   rw      every bit marked rw can be written to 1 and to 0 and reads back what was written
//   r       a bit marked r (read only) does not change when it is written
//   rc_w0 / rc_w1   such a flag cannot be set by software (writing 1 / 0 to it does not set it); a flag that is 1 after reset is cleared by the right write
//   w       a write-only bit reads 0
//   res     a reserved bit reads 0 and stays 0 when 1 is written
// Data registers (DR) and a few registers whose write starts hardware are skipped (SKIP below) and checked by the firmware tests instead.
// usage: python3 tools/f1-coverage/extract.py <cmsis dir> > /tmp/f1regs.json
//        python3 tools/f1-coverage/rmparse.py rm.txt > /tmp/rm.json
//        node tools/build.js && node tools/f1-coverage/coverage.js /tmp/f1regs.json /tmp/rm.json
// Writes docs/bluepill-coverage.md (and /tmp/f1-coverage.json with every row).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..');
const I = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), R = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const { CM3 } = new Function(fs.readFileSync(process.env.PF_HTML || path.join(ROOT, 'public/simulator/index.html'), 'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1] + ';return {CM3}')();
const host = { gpio() {}, readPin: () => 0, diag() {}, serial() {}, uartTx() {}, analog: () => 0, pwm() {} };
const FW = new Uint8Array(fs.readFileSync(path.join(ROOT, 'tests/fw/out/t_uidle.bin')));

// RM0008 chapter of each block (chapter 7 = RCC of the low- to XL-density parts, chapter 8 is the connectivity line)
const CH = { RCC: 7, GPIO: 9, AFIO: 9, EXTI: 10, ADC: 11, DMA: 13, TIM1: 14, TIM: 15, RTC: 18, IWDG: 19, WWDG: 20, SPI: 25, I2C: 26, USART: 27, PWR: 5, BKP: 6, FLASH: 3, CRC: 4 };
const fam = n => /^GPIO[A-E]$/.test(n) ? 'GPIO' : n == 'TIM1' ? 'TIM1' : /^TIM\d$/.test(n) ? 'TIM' : /^USART\d$/.test(n) ? 'USART' : /^I2C\d$/.test(n) ? 'I2C' : /^ADC\d$/.test(n) ? 'ADC' :
  /^SPI\d$/.test(n) ? 'SPI' : /^DMA1/.test(n) ? 'DMA' : n;
const rmPrefix = f => ({ GPIO: 'GPIOx_', TIM: 'TIMx_', TIM1: 'TIMx_', USART: 'USART_', I2C: 'I2C_', ADC: 'ADC_', SPI: 'SPI_', DMA: 'DMA_' })[f] || f + '_';
function rmOf(inst, reg) {
  const f = fam(inst), ch = CH[f]; if (!ch) return null;
  const pre = rmPrefix(f), n = reg.replace(/\[(\d+)\]/, (m, d) => String(+d + 1));
  const cands = [pre + n, pre + n.replace(/\d+$/, 'x'), pre + n.replace(/\d/, 'x')];
  for (const c of cands) { const r = R.find(x => x.chapter == ch && x.names.includes(c)); if (r) return r }
  return null;
}
// the blocks this check covers (the others are listed as present or not)
const SCOPE = /^(GPIO[A-C]|AFIO|EXTI|RCC|TIM[1-4]|USART[1-3]|I2C[12]|ADC1|SPI[12]|DMA1(_Channel[1-7])?|IWDG|WWDG|RTC|BKP|PWR|FLASH|CRC)$/;
// clock enable of each block: [register offset in RCC, bit]
const CLK = { GPIOA: [0x18, 2], GPIOB: [0x18, 3], GPIOC: [0x18, 4], GPIOD: [0x18, 5], GPIOE: [0x18, 6], AFIO: [0x18, 0], ADC1: [0x18, 9], ADC2: [0x18, 10], TIM1: [0x18, 11],
  SPI1: [0x18, 12], USART1: [0x18, 14], TIM2: [0x1C, 0], TIM3: [0x1C, 1], TIM4: [0x1C, 2], WWDG: [0x1C, 11], SPI2: [0x1C, 14], USART2: [0x1C, 17], USART3: [0x1C, 18],
  I2C1: [0x1C, 21], I2C2: [0x1C, 22], USB: [0x1C, 23], CAN1: [0x1C, 25], BKP: [0x1C, 27], PWR: [0x1C, 28], DMA1: [0x14, 0], CRC: [0x14, 6] };
const clkOf = n => CLK[n.replace(/_Channel\d$/, '')];
// registers whose read value is not what was written (data registers) or whose write starts something: checked by the firmware tests
const SKIP = { DR: 'data register', BSRR: 'write-only action register (reads 0)', BRR: 'write-only action register', KR: 'key register', SWIER: 'a write raises an interrupt',
  EGR: 'event generation (bits clear themselves)', LCKR: 'lock sequence', DMAR: 'DMA burst window', JDR1: 'data', JDR2: 'data', JDR3: 'data', JDR4: 'data', IDR: 'pin levels' };
function fresh(clocks, bd) {
  const M = new CM3(host); M.ramZero = true; M.load(FW); M.reset();
  if (clocks || bd) { M.wr(0x40021014, 4, 0x57); M.wr(0x40021018, 4, 0x5E7D); M.wr(0x4002101C, 4, 0x1AE64807) }
  if (bd) M.wr(0x40007000, 4, 0x100);   // PWR_CR.DBP: the backup domain (RTC, BKP, RCC_BDCR) is write-protected after reset
  return M;
}
const owner = (M, a) => M.regions.find(g => a >= g.lo && a < g.hi);
const hx = (v, w) => '0x' + (v >>> 0).toString(16).toUpperCase().padStart(w || 8, '0');
// bits whose behaviour the simple write / read test cannot show, checked by hand against RM0008 (and by the firmware tests)
const HAND = {
  'RCC CR 0': 'HSION cannot be cleared while the HSI is the system clock (7.3.1); tested in t_bp',
  'I2C CR1 8': 'START is cleared by hardware while PE = 0 and when the START has been sent (26.6.1)', 'I2C CR1 9': 'STOP is cleared by hardware while PE = 0 and once the STOP is sent',
  'I2C OAR1 14': 'bit 14 "should always be kept at 1 by software": stored', 'ADC CR2 2': 'CAL: set by software, cleared by hardware when the calibration ends (not started while ADON = 0)',
  'ADC CR2 3': 'RSTCAL: set by software, cleared by hardware', 'ADC CR2 22': 'SWSTART: cleared by hardware when the conversion starts', 'ADC CR2 21': 'JSWSTART: cleared by hardware when the conversion starts',
  ...Object.fromEntries([31, 30, 29, 28, 27, 26].map(b => ['RCC CSR ' + b, 'reset flag: set by hardware, cleared by RMVF (7.3.10); tested in t_bp'])), 'RCC CSR 24': 'RMVF: a write of 1 clears the reset flags; reads 0 here (the manual does not say what it reads)' ,
  ...Object.fromEntries([...Array(16).keys()].flatMap(b => ['CNTH', 'CNTL', 'PRLH', 'PRLL', 'ALRH', 'ALRL', 'DIVH', 'DIVL'].map(r => ['RTC ' + r + ' ' + b, 'written only in configuration mode (CNF), the value lands 3 RTCCLK cycles after CNF is cleared (18.3.4); PRL and ALR are write-only: tested in t_bp']))),
  ...Object.fromEntries([...Array(12).keys()].flatMap(b => [['IWDG RLR ' + b, 'needs the 0x5555 key and takes 5 LSI cycles (RVU): tested in t_bp'], ['IWDG PR ' + b, 'needs the 0x5555 key and takes 5 LSI cycles (PVU): tested in t_bp']])),
  'SPI CR1 12': 'CRCNEXT: cleared by hardware once the CRC has been sent', 'RCC BDCR 16': 'BDRST: resets the whole backup domain while set',
  'RCC BDCR 9': 'RTCSEL is written once until BDRST (7.3.9): tested in t_bp', 'RCC BDCR 8': 'RTCSEL is written once until BDRST (7.3.9): tested in t_bp' };
// reset values a read cannot show: write-only registers (they read 0 here; the manual gives the value the hardware starts with)
const HANDRST = { 'RTC PRLL': 1, 'RTC ALRH': 1, 'RTC ALRL': 1, 'RTC PRLH': 1 };
const rows = [];
for (const blk of I) {
  if (/^(OB|SCnSCB|NVIC|SCB|SysTick|ADC12_COMMON|DBGMCU)$/.test(blk.inst)) continue;   // the core (shared with the LPC1768, checked there) and aliases
  const inScope = SCOPE.test(blk.inst);
  for (const r of blk.regs) {
    const a = blk.base + r.off, rm = rmOf(blk.inst, r.name), rcc = blk.inst == 'RCC';
    const row = { blk: blk.inst, name: r.name, a, rm: rm ? rm.names[0] + ' (' + (rm.sec || 'section ' + rm.chapter) + ')' : '', model: !!owner(fresh(false), a), issues: [], skip: '' };
    rows.push(row);
    if (!inScope) continue;
    if (!rm) { row.skip = 'not in RM0008'; continue }
    if (!row.model) continue;
    const base = r.name.replace(/\[\d+\]$/, '').replace(/^.*\./, '');
    if (SKIP[base]) row.skip = SKIP[base];
    const width = rm.width || 32, wmask = width >= 32 ? 0xFFFFFFFF : (1 << width) - 1;
    const rd = M => M.rd(a, 4) >>> 0, wr = (M, v) => M.wr(a, 4, v >>> 0), bd = /^(RTC|BKP)$/.test(blk.inst) || (rcc && r.name == 'BDCR');
    // reset value
    let M = fresh(!rcc, bd);
    if (rm.reset != null && !HANDRST[blk.inst + ' ' + r.name]) { const v = rd(M), m = rm.rmask & wmask; if (((v ^ rm.reset) & m) >>> 0) row.issues.push(`reset value ${hx(v & wmask, width / 4)}, RM0008: ${hx(rm.reset & wmask, width / 4)}${m != wmask ? ' (mask ' + hx(m, width / 4) + ')' : ''}`) }
    if (row.skip) continue;
    // every bit by its access type
    const bad = {};
    const note = (k, b) => (bad[k] = bad[k] || []).push(b);
    // RM0008 covers the whole F10x family: a bit of a peripheral this part does not have (TIM8RST, ADC3RST, EXTI line 19 ...) is absent from
    // ST's stm32f103xb.h and is reserved here
    const hdr = new Set(); (r.bits || []).forEach(f => { for (let q = f.pos; q < f.pos + f.width; q++) hdr.add(q) });
    for (let b = 0; b < width; b++) {
      let acc = rm.acc[b] || 'res'; if (/^SPI/.test(blk.inst) && /^I2S/.test(r.name)) acc = 'res';   // no I2S on the medium-density parts
      if (acc != 'res' && (/^(RCC|EXTI)$/.test(blk.inst) || r.name == 'MAPR2') && !hdr.has(b)) acc = 'res';
      const hk = HAND[blk.inst.replace(/\d$/, 'x') + ' ' + r.name.replace(/\[\d+\]/, '') + ' ' + b] || HAND[fam(blk.inst) + ' ' + r.name.replace(/\[\d+\]/, '') + ' ' + b]; if (hk) { (row.hand = row.hand || []).push(b + ": " + hk); continue }
      M = fresh(!rcc, bd); const v0 = rd(M), bit = (v0 >>> b) & 1, m = (1 << b) >>> 0;
      if (acc == 'rw') { wr(M, v0 ^ m); const v1 = rd(M); if (((v1 >>> b) & 1) == bit) note('rw bits that do not read back what was written', b);
        else { wr(M, v1 ^ m); if (((rd(M) >>> b) & 1) != bit) note('rw bits that can be set but not cleared (or the reverse)', b) } }
      else if (acc == 'r') { wr(M, v0 ^ m); if (((rd(M) >>> b) & 1) != bit) note('read-only bits that a write changes', b) }
      else if (acc == 'rc_w0') { if (bit) { wr(M, v0 & ~m); if ((rd(M) >>> b) & 1) note('rc_w0 flags that writing 0 does not clear', b) } else { wr(M, v0 | m); if ((rd(M) >>> b) & 1) note('rc_w0 flags that writing 1 sets', b) } }
      else if (acc == 'rc_w1') { if (!bit) { wr(M, v0 & ~m); if ((rd(M) >>> b) & 1) note('rc_w1 flags that writing 0 sets', b); M = fresh(!rcc); wr(M, rd(M) | m); if ((rd(M) >>> b) & 1) note('rc_w1 flags that writing 1 sets', b) } }
      else if (acc == 'w') { if (bit) note('write-only bits that read 1', b) }
      else if (acc == 'res') { if (bit && !(rm.reset != null && ((rm.reset >>> b) & 1))) note('reserved bits that read 1', b); else if (!bit) { wr(M, v0 | m); if ((rd(M) >>> b) & 1) note('reserved bits that store a written 1', b) } }
      // rs, rt_w, t: set-only / toggle bits, checked by the firmware tests
    }
    for (const k in bad) row.issues.push(k + ': ' + bad[k].sort((x, y) => y - x).map(b => { const f = rm.bits.find(q => b >= q.lo && b <= q.hi); return b + (f && f.name != 'Reserved' ? ' ' + f.name : '') }).join(', '));
  }
}
// ---- report
const by = {}; rows.forEach(r => (by[r.blk] = by[r.blk] || []).push(r));
let md = `# STM32F103 (Blue Pill) register coverage\n\nGenerated by \`tools/f1-coverage\` from ST's CMSIS header (stm32f103xb.h) and the reference manual RM0008 Rev 21 ` +
  `(reset values and the access type of every bit, read from its register diagrams). Checked on a fresh chip with every clock on:\n\n` +
  `* **reset**: the value after reset equals RM0008's (undefined bits not compared)\n* **bits**: rw bits store 0 and 1, read-only bits ignore writes, ` +
  `rc_w0 / rc_w1 flags cannot be set by software, write-only and reserved bits read 0\n* **skipped**: data registers and registers whose write starts something; their behaviour is in the firmware tests\n\n` +
  `"OK" means the register behaves as RM0008 says at the register level. What the bits *do* is listed by hand in the last section.\n\n` +
  `| Block | Registers | Model | OK | With issues | Skipped |\n|---|---|---|---|---|---|\n`;
let tot = [0, 0, 0, 0], det = '', none = [];
for (const k in by) {
  const g = by[k], inS = SCOPE.test(k), mod = g.filter(r => r.model), ok = mod.filter(r => !r.issues.length && !r.skip), iss = mod.filter(r => r.issues.length), sk = mod.filter(r => r.skip && !r.issues.length);
  if (!mod.length) none.push(k);
  tot[0] += g.length; tot[1] += mod.length; tot[2] += ok.length; tot[3] += iss.length;
  md += `| ${k} | ${g.length} | ${mod.length ? mod.length == g.length ? 'yes' : mod.length + ' of ' + g.length : 'no model'} | ${inS && mod.length ? ok.length : ''} | ${iss.length || ''} | ${sk.length || ''} |\n`;
  if (iss.length) det += `\n### ${k}\n` + iss.map(r => `* **${r.name}** (${r.rm}, ${hx(r.a)}): ` + r.issues.join('; ')).join('\n') + '\n';
}
md += `| **total** | ${tot[0]} | ${tot[1]} | ${tot[2]} | ${tot[3]} | |\n\n## Blocks with no model\n\n${none.join(', ')}\n\n## Registers with issues\n${det || '\nnone\n'}`;
const HANDF = path.join(__dirname, 'functional.md');
if (fs.existsSync(HANDF)) md += '\n' + fs.readFileSync(HANDF, 'utf8');
if (!process.env.PF_HTML) { fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true }); fs.writeFileSync(path.join(ROOT, 'docs/bluepill-coverage.md'), md) }
fs.writeFileSync('/tmp/f1-coverage.json', JSON.stringify(rows));
console.log(md.split('\n## Blocks with no model')[0].split('\n').filter(l => l.startsWith('|')).join('\n')); console.log(det);
