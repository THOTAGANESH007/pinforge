// Runs the reference cases from gen.py (Unicorn, Cortex-M3 or with m4 Cortex-M4F) on PinForge's core and compares registers, NZCVQ flags,
// the RAM window and the stack; for the Cortex-M4 also the GE flags, S0-S31 and FPSCR.
// usage: node tools/core-diff/check.js /tmp/cases.json [--all]      exit code 1 when a case differs. Groups the failures by instruction.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..');
const { CortexM } = new Function(fs.readFileSync(process.env.PF_HTML || path.join(ROOT, 'public/simulator/index.html'), 'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1] + ';return {CortexM}')();
const D = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), ALL = process.argv.includes('--all');
const hx = v => '0x' + (v >>> 0).toString(16);
let pass = 0; const fails = [], byIns = {};
for (const k of D.cases) {
  const T = new CortexM({}, { flashBase: 0, flashSize: 0x10000, ramBase: D.RAM, ramSize: 0x10000, ramZero: true, prioBits: 5, cpuid: D.m4 ? 0x410FC241 : undefined });
  const code = Buffer.from(k.code, 'hex'); T.load(code, 0); T.reset();
  const ram = Buffer.from(k.ram, 'hex'); for (let i = 0; i < ram.length; i++) T.ram[D.WIN - 0x1000 - D.RAM + i] = ram[i];
  for (let i = 0; i < 13; i++) T.r[i] = k.regs[i] | 0;
  T.r[13] = D.STK; T.r[14] = -1; T.r[15] = 0; T.setx((k.flags | (1 << 24)) >>> 0); T.ipsr = 0;
  if (D.m4) { T.fpu.cpacr = 0xF00000; for (let i = 0; i < 32; i++) T.fpu.S[i] = k.s[i] }
  let err = null;
  try { for (let s = 0; s < 400 && (T.r[15] >>> 0) !== k.end && !T.halted; s++) T.step(); } catch (e) { err = e.message }
  const diffs = [];
  if (err || T.halted) diffs.push('stopped: ' + (err || T.halted));
  else {
    if ((T.r[15] >>> 0) !== k.end) diffs.push('pc ' + hx(T.r[15]) + ' (end ' + hx(k.end) + ')');
    for (let i = 0; i < 15; i++) if ((T.r[i] >>> 0) !== (k.xr[i] >>> 0)) diffs.push((i == 13 ? 'sp' : i == 14 ? 'lr' : 'r' + i) + ' ' + hx(T.r[i]) + ' expected ' + hx(k.xr[i]));
    const ps = (T.xpsr() & (D.m4 ? 0xF80F0000 : 0xF8000000)) >>> 0; if (ps !== (k.xpsr >>> 0)) diffs.push('flags ' + hx(ps) + ' expected ' + hx(k.xpsr));
    const got = Buffer.from(T.ram.subarray(D.WIN - 0x1000 - D.RAM, D.WIN - 0x1000 - D.RAM + 0x2000)).toString('hex');
    if (got !== k.xram) { let i = 0; while (got[i] === k.xram[i]) i++; diffs.push('memory at ' + hx(D.WIN - 0x1000 + (i >> 1))) }
    if (D.m4) {
      for (let i = 0; i < 32; i++) if (T.fpu.S[i] !== k.xs[i] >>> 0) diffs.push('s' + i + ' ' + hx(T.fpu.S[i]) + ' expected ' + hx(k.xs[i]) + ' (start ' + hx(k.s[i]) + ')');
      if (T.fpu.fpscr >>> 0 !== k.xfpscr >>> 0) diffs.push('fpscr ' + hx(T.fpu.fpscr) + ' expected ' + hx(k.xfpscr) + ' (start ' + hx(k.regs[11]) + ')');
    }
    const st = Buffer.from(T.ram.subarray(D.STK - 0x40 - D.RAM, D.STK - D.RAM)).toString('hex'); if (st !== k.xstk) diffs.push('stack memory');
  }
  if (!diffs.length) { pass++; continue }
  fails.push({ asm: k.asm, diffs });
  // the instruction most likely at fault: the first mnemonic in the case that no passing case... (group by every mnemonic in the case)
  for (const l of k.asm) for (const m of l.split('\n')) { const w = m.trim().split(/\s+/)[0]; if (w) byIns[w] = (byIns[w] || 0) + 1 }
}
console.log(`${pass} of ${D.cases.length} cases match the reference (Unicorn ${D.m4 ? 'Cortex-M4F' : 'Cortex-M3'})`);
if (fails.length) {
  const passIns = {}; // mnemonics seen in passing cases
  console.log('mnemonics in failing cases (count): ' + Object.entries(byIns).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', '));
  for (const f of fails.slice(0, ALL ? 1e9 : 25)) console.log('--- ' + f.asm.join(' ; ').replace(/\n/g, ' ; ') + '\n    ' + f.diffs.join(' | '));
  process.exit(1);
}
