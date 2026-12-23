// The Cortex-M4F core: the FPU off (UsageFault NOCP), exception entry / return with the floating-point context (extended frame,
// EXC_RETURN 0xFFFFFFE9 / E1, lazy stacking, FPCCR.LSPEN = 0, CONTROL.FPCA, FPDSCR, nested handlers), the ID registers, and the
// Cortex-M3 refusing the M4 instructions. Firmware: tests/fw/m4/m4_fpctx.s (built by run-all.sh into fw/out/m4_fpctx.bin).
// The instructions themselves are checked against Unicorn by tools/core-diff (gen.py ... m4).
const fs = require('fs'), path = require('path'), cp = require('child_process');
const HTML = process.env.PF_HTML || path.join(__dirname, '../public/simulator/index.html');
const { CortexM } = new Function(fs.readFileSync(HTML, 'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1] + ';return {CortexM}')();
let fails = 0; const ck = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '   got ' + x)); if (!c) fails++ };
const hx = v => '0x' + (v >>> 0).toString(16).toUpperCase();
const BIN = path.join(__dirname, 'fw/out/m4_fpctx.bin');
if (!fs.existsSync(BIN)) {   // build it here when the runner has not
  const o = '/tmp/pf_m4_fpctx';
  cp.execSync(`arm-none-eabi-as -mcpu=cortex-m4 -mfpu=fpv4-sp-d16 ${path.join(__dirname, 'fw/m4/m4_fpctx.s')} -o ${o}.o && arm-none-eabi-ld -e 0 -Ttext=0 ${o}.o -o ${o}.elf && arm-none-eabi-objcopy -O binary ${o}.elf ${BIN}`);
}
const bin = fs.readFileSync(BIN);
const mk = cpuid => { const T = new CortexM({}, { flashBase: 0, flashSize: 0x10000, ramBase: 0x20000000, ramSize: 0x10000, ramZero: true, cpuid }); T.load(bin, 0); T.reset(); return T };
const w = (T, a) => T.peek(a, 4) >>> 0;
const RES = 0x20000000, RES2 = 0x20000200;
{
  const T = mk(0x410FC241), done = w(T, 0x1C) & ~1;
  let n = 0; while ((T.r[15] >>> 0) !== done && !T.halted && n < 20000) { T.step(); n++ }
  ck('the M4 firmware reaches the end', (T.r[15] >>> 0) === done, hx(T.r[15]) + ' after ' + n + ' steps ' + (T.halted || ''));
  const r = i => w(T, RES + 4 * i), h = (m, o) => w(T, RES2 + m * 128 + o);
  ck('CPUID reads 0x410FC241 (Cortex-M4 r0p1)', w(T, 0xE000ED00) === 0x410FC241, hx(w(T, 0xE000ED00)));
  ck('MVFR0 / MVFR1: FPv4-SP', w(T, 0xE000EF40) === 0x10110021 && w(T, 0xE000EF44) === 0x11000011, hx(w(T, 0xE000EF40)) + ' ' + hx(w(T, 0xE000EF44)));
  ck('CCR.STKALIGN is 1 from reset', (w(T, 0xE000ED14) & 0x200) !== 0, hx(w(T, 0xE000ED14)));
  // 1. the FPU off
  ck('FP instruction with CPACR = 0: UsageFault NOCP (CFSR 0x00080000)', r(0) === 0x00080000, hx(r(0)));
  ck('the UsageFault came from thread code without FP context: EXC_RETURN 0xFFFFFFF9', r(1) === 0xFFFFFFF9, hx(r(1)));
  ck('after the handler turned the FPU on, the instruction ran again and the program went on', r(2) === 1, r(2));
  // 2. lazy stacking
  ck('handler entered with EXC_RETURN 0xFFFFFFE9 (extended frame, thread, MSP)', h(1, 0) === 0xFFFFFFE9, hx(h(1, 0)));
  ck('the extended frame is 0x68 bytes: MSP 0x20007F98', h(1, 16) === 0x20007F98, hx(h(1, 16)));
  ck('FPCCR on entry: ASPEN LSPEN LSPACT THREAD HFRDY (0xC0000019)', h(1, 4) === 0xC0000019, hx(h(1, 4)));
  ck('FPCAR points at the frame\'s S0 slot (MSP + 0x20)', h(1, 8) === 0x20007FB8, hx(h(1, 8)));
  ck('CONTROL in the handler: FPCA = 0 (no FP context yet)', h(1, 12) === 0, hx(h(1, 12)));
  ck('lazy: S0 is not written at entry', h(1, 20) === 0, hx(h(1, 20)));
  ck('the handler\'s first FP instruction saves the thread\'s S0 into the frame', h(1, 24) === 0x11111111, hx(h(1, 24)));
  ck('... and clears FPCCR.LSPACT', h(1, 28) === 0xC0000018, hx(h(1, 28)));
  ck('... and sets CONTROL.FPCA', h(1, 32) === 4, hx(h(1, 32)));
  ck('... and the handler\'s FPSCR takes its modes from FPDSCR (round towards zero), the flags stay', h(1, 36) === 0x20C00013, hx(h(1, 36)));
  ck('the stack pointer is back where it was', r(3) === 0x20008000 && r(4) === 0x20008000, hx(r(3)) + ' ' + hx(r(4)));
  const tbl = [0x11111111, 0x3F800001, 0x40000002, 0x40400003, 0x40800004, 0x40A00005, 0x40C00006, 0x40E00007, 0x41000008, 0x41100009, 0x4120000A, 0x4130000B, 0x4140000C, 0x4150000D, 0x4160000E, 0x4170000F];
  const back = tbl.map((_, i) => w(T, RES + 0x100 + 4 * i));
  ck('the thread gets S0-S15 back although the handler changed them', back.every((v, i) => v === tbl[i]), back.map(hx).join(' '));
  ck('the thread gets its FPSCR back (round towards plus infinity and its flags)', r(5) === 0x20400013, hx(r(5)));
  ck('CONTROL.FPCA = 1 again in the thread', r(6) === 4, hx(r(6)));
  // 3. a handler without FP
  ck('handler without FP: the frame slot keeps the old value (nothing saved)', h(0, 20) === 0x11111111, hx(h(0, 20)));
  ck('handler without FP: FPCCR.LSPACT was 1 inside', h(0, 4) === 0xC0000019, hx(h(0, 4)));
  ck('... and is 0 after the return, S0 unchanged', r(8) === 0xC0000018 && r(7) === 0x22222222, hx(r(8)) + ' ' + hx(r(7)));
  // 4. LSPEN = 0
  ck('LSPEN = 0: S0 saved at entry', h(2, 20) === 0x33333333, hx(h(2, 20)));
  ck('LSPEN = 0: FPCCR left alone (no LSPACT)', h(2, 4) === 0x80000000, hx(h(2, 4)));
  ck('LSPEN = 0: the thread gets S0 back', r(9) === 0x33333333, hx(r(9)));
  // 5. no FP context
  ck('CONTROL.FPCA = 0: the basic frame (MSP 0x20007FE0) and EXC_RETURN 0xFFFFFFF9', h(4, 0) === 0xFFFFFFF9 && h(4, 16) === 0x20007FE0, hx(h(4, 0)) + ' ' + hx(h(4, 16)));
  // 6. nested
  const st = o => w(T, RES2 + 0x300 + o);
  ck('nested: the pre-empting handler gets EXC_RETURN 0xFFFFFFE1 (extended frame, handler)', st(52) === 0xFFFFFFE1, hx(st(52)));
  ck('nested: FPCCR LSPACT HFRDY, not THREAD (0xC0000011)', st(56) === 0xC0000011, hx(st(56)));
  ck('nested: FPCAR at the second frame (0x20007F50)', st(60) === 0x20007F50, hx(st(60)));
  ck('nested: the outer handler\'s S7 (-1.0) saved by the inner handler\'s first FP instruction', st(64) === 0xBF800000, hx(st(64)));
  ck('nested: the outer handler gets its S7 (-1.0) and S0 (2.0) back', h(3, 44) === 0xBF800000 && h(3, 48) === 0x40000000, hx(h(3, 44)) + ' ' + hx(h(3, 48)));
  ck('nested: the thread gets its S0 and S7 back', r(10) === 0x44444444 && r(11) === 0x40E00007, hx(r(10)) + ' ' + hx(r(11)));
}
{ // the Cortex-M3: no FPU, no DSP instructions
  const T = mk(undefined);
  for (let i = 0; i < 300; i++) T.step();
  ck('Cortex-M3: an FP instruction is UsageFault NOCP, and CPACR stays 0', (w(T, RES) & 0x00080000) !== 0 && w(T, 0xE000ED88) === 0, hx(w(T, RES)));
  const U = new CortexM({}, { flashBase: 0, flashSize: 0x1000, ramBase: 0x20000000, ramSize: 0x1000, ramZero: true });
  const code = [0x20001000, 0x41, 0, 0, 0, 0, 0, 0], b = Buffer.alloc(0x60); code.forEach((v, i) => b.writeUInt32LE(v, i * 4));
  b.writeUInt16LE(0xFA92, 0x40); b.writeUInt16LE(0xF003, 0x42);   // SADD16 r0, r2, r3
  U.load(b, 0); U.reset(); U.scb.shcsr |= 1 << 18; U.step();
  ck('Cortex-M3: SADD16 is UsageFault UNDEFINSTR', (U.scb.cfsr & 0x10000) !== 0, hx(U.scb.cfsr));
  const V = mk(0x410FC241); V.load(b, 0); V.reset(); V.r[2] = 0x00010002; V.r[3] = 0x00030004; V.step();
  ck('Cortex-M4: SADD16 adds the halfwords (0x00040006) and sets GE', (V.r[0] >>> 0) === 0x00040006 && V.GE === 15, hx(V.r[0]) + ' GE ' + V.GE);
}
process.exit(fails ? 1 : 0);
