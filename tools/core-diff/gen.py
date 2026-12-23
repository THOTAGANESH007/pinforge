#!/usr/bin/env python3
"""Instruction-level reference for the PinForge Cortex-M3 / Cortex-M4F core: random Thumb-2 instruction sequences, assembled by GNU as and run
on the Unicorn engine (QEMU's ARM CPU, Cortex-M3 or Cortex-M4 model). Writes cases.json: code, start state, end state. check.js runs the same
cases on PinForge's core and compares registers, flags and memory (and with m4: the DSP instructions, S0-S31 and FPSCR).
usage: python3 gen.py [cases=3000] [seed=1] [m4] > /tmp/cases.json
Reserved registers: r7 = base address of a 4 KB RAM window for loads / stores (writeback forms move it a little), sp = a stack in RAM.
With m4 every case starts with VMSR FPSCR, r11 (the first FP instruction makes a new FP context, FPSCR mode bits from FPDSCR = 0, on both
engines; the VMSR then sets the case's FPSCR) and r11 holds the start FPSCR."""
import sys, random, subprocess, tempfile, os, json
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_THUMB, UC_MODE_MCLASS, UcError
from unicorn.arm_const import *

N = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
random.seed(int(sys.argv[2]) if len(sys.argv) > 2 else 1)
M4 = len(sys.argv) > 3 and sys.argv[3] in ('m4', 'm4fp')   # m4fp: floating-point instructions only
CPU = 'cortex-m4' if M4 else 'cortex-m3'
import struct
RAM, RAMSZ, WIN, STK = 0x10000000, 0x10000, 0x10004000, 0x1000C000
LO = ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6']           # low registers that may be written (r7 is the base)
HI = ['r8', 'r9', 'r10', 'r11', 'r12']
ANY = LO + HI
SRC = ANY + ['r7']
CC = ['eq', 'ne', 'cs', 'cc', 'mi', 'pl', 'vs', 'vc', 'hi', 'ls', 'ge', 'lt', 'gt', 'le']
R = random.choice
def lo(): return R(LO)
def rd(): return R(ANY)
def rs(): return R(SRC)
def imm(n): return random.randrange(0, 1 << n)
def mimm():  # a Thumb-2 modified immediate
    k = random.randrange(5)
    b = imm(8)
    if k == 0: return b
    if k == 1: return b * 0x00010001
    if k == 2: return (b << 8) * 0x00010001
    if k == 3: return b * 0x01010101
    return ((0x80 | imm(7)) << random.randrange(1, 25)) & 0xFFFFFFFF
def sh():
    t = R(['lsl', 'lsr', 'asr', 'ror'])
    return '' if random.random() < .25 else (', rrx' if random.random() < .1 else f', {t} #{random.randrange(1, 32)}')
def off(n, step=1): return imm(n) * step

T = [
 # ---- 16-bit data processing
 lambda: f'adds {lo()}, {lo()}, {lo()}', lambda: f'subs {lo()}, {lo()}, {lo()}', lambda: f'adds {lo()}, {lo()}, #{imm(3)}',
 lambda: f'subs {lo()}, {lo()}, #{imm(3)}', lambda: f'movs {lo()}, #{imm(8)}', lambda: f'cmp {lo()}, #{imm(8)}', lambda: f'adds {lo()}, #{imm(8)}',
 lambda: f'subs {lo()}, #{imm(8)}', lambda: f'ands {lo()}, {lo()}', lambda: f'eors {lo()}, {lo()}', lambda: f'orrs {lo()}, {lo()}',
 lambda: f'bics {lo()}, {lo()}', lambda: f'mvns {lo()}, {lo()}', lambda: f'tst {lo()}, {lo()}', lambda: f'cmp {lo()}, {lo()}', lambda: f'cmn {lo()}, {lo()}',
 lambda: f'adcs {lo()}, {lo()}', lambda: f'sbcs {lo()}, {lo()}', lambda: f'rors {lo()}, {lo()}', lambda: f'negs {lo()}, {lo()}',
 lambda: f'muls {lo()}, {lo()}, {(x:=lo())}'.replace(f', {x}', f', {x}'),
 lambda: f'lsls {lo()}, {lo()}, #{imm(5)}', lambda: f'lsrs {lo()}, {lo()}, #{random.randrange(1, 33)}', lambda: f'asrs {lo()}, {lo()}, #{random.randrange(1, 33)}',
 lambda: f'lsls {lo()}, {lo()}', lambda: f'lsrs {lo()}, {lo()}', lambda: f'asrs {lo()}, {lo()}',
 lambda: f'mov {rd()}, {rs()}', lambda: f'add {rd()}, {rs()}', lambda: f'cmp {rs()}, {R(HI)}',
 lambda: f'sxtb {lo()}, {lo()}', lambda: f'sxth {lo()}, {lo()}', lambda: f'uxtb {lo()}, {lo()}', lambda: f'uxth {lo()}, {lo()}',
 lambda: f'rev {lo()}, {lo()}', lambda: f'rev16 {lo()}, {lo()}', lambda: f'revsh {lo()}, {lo()}',
 # ---- 32-bit data processing, immediate
 *[ (lambda op=op: f'{op} {rd()}, {rs()}, #{mimm()}') for op in ['and.w', 'ands.w', 'orr.w', 'orrs.w', 'eor.w', 'eors.w', 'bic.w', 'bics.w', 'orn', 'orns',
     'add.w', 'adds.w', 'sub.w', 'subs.w', 'adc.w', 'adcs.w', 'sbc.w', 'sbcs.w', 'rsb.w', 'rsbs.w'] ],
 *[ (lambda op=op: f'{op} {rd()}, #{mimm()}') for op in ['mov.w', 'movs.w', 'mvn.w', 'mvns.w'] ],
 *[ (lambda op=op: f'{op} {rs()}, #{mimm()}') for op in ['tst.w', 'teq.w', 'cmp.w', 'cmn.w'] ],
 lambda: f'addw {rd()}, {rs()}, #{imm(12)}', lambda: f'subw {rd()}, {rs()}, #{imm(12)}', lambda: f'movw {rd()}, #{imm(16)}', lambda: f'movt {rd()}, #{imm(16)}',
 # ---- 32-bit data processing, shifted register
 *[ (lambda op=op: f'{op} {rd()}, {rs()}, {rs()}{sh()}') for op in ['and.w', 'ands.w', 'orr.w', 'orrs.w', 'eor.w', 'eors.w', 'bic.w', 'bics.w', 'orn', 'orns',
     'add.w', 'adds.w', 'sub.w', 'subs.w', 'adc.w', 'adcs.w', 'sbc.w', 'sbcs.w', 'rsb.w', 'rsbs.w'] ],
 *[ (lambda op=op: f'{op} {rd()}, {rs()}{sh()}') for op in ['mov.w', 'movs.w', 'mvn.w', 'mvns.w'] ],
 *[ (lambda op=op: f'{op} {rs()}, {rs()}{sh()}') for op in ['tst.w', 'teq.w', 'cmp.w', 'cmn.w'] ],
 *[ (lambda op=op: f'{op} {rd()}, {rs()}, {rs()}') for op in ['lsl.w', 'lsls.w', 'lsr.w', 'lsrs.w', 'asr.w', 'asrs.w', 'ror.w', 'rors.w'] ],
 lambda: f'rrx {rd()}, {rs()}', lambda: f'rrxs {rd()}, {rs()}',
 # ---- bit field, extend, misc
 lambda: (lambda l: f'ubfx {rd()}, {rs()}, #{l}, #{random.randrange(1, 33 - l)}')(imm(5)),
 lambda: (lambda l: f'sbfx {rd()}, {rs()}, #{l}, #{random.randrange(1, 33 - l)}')(imm(5)),
 lambda: (lambda l: f'bfi {rd()}, {rs()}, #{l}, #{random.randrange(1, 33 - l)}')(imm(5)),
 lambda: (lambda l: f'bfc {rd()}, #{l}, #{random.randrange(1, 33 - l)}')(imm(5)),
 lambda: f'clz {rd()}, {rs()}', lambda: f'rbit {rd()}, {rs()}', lambda: f'rev.w {rd()}, {rs()}', lambda: f'rev16.w {rd()}, {rs()}', lambda: f'revsh.w {rd()}, {rs()}',
 *[ (lambda op=op: f'{op} {rd()}, {rs()}' + R(['', ', ror #8', ', ror #16', ', ror #24'])) for op in ['sxtb.w', 'sxth.w', 'uxtb.w', 'uxth.w'] ],
 *[ (lambda op=op: f'{op} {rd()}, {rs()}, {rs()}' + R(['', ', ror #8', ', ror #16', ', ror #24'])) for op in ['sxtab', 'sxtah', 'uxtab', 'uxtah'] ],
 lambda: f'ssat {rd()}, #{random.randrange(1, 33)}, {rs()}' + R(['', f', lsl #{imm(5)}', f', asr #{random.randrange(1, 32)}']),
 lambda: f'usat {rd()}, #{imm(5)}, {rs()}' + R(['', f', lsl #{imm(5)}', f', asr #{random.randrange(1, 32)}']),
 # ---- multiply / divide
 lambda: f'mul {rd()}, {rs()}, {rs()}', lambda: f'mla {rd()}, {rs()}, {rs()}, {rs()}', lambda: f'mls {rd()}, {rs()}, {rs()}, {rs()}',
 lambda: (lambda a, b: f'umull {a}, {b}, {rs()}, {rs()}')(*random.sample(ANY, 2)), lambda: (lambda a, b: f'smull {a}, {b}, {rs()}, {rs()}')(*random.sample(ANY, 2)),
 lambda: (lambda a, b: f'umlal {a}, {b}, {rs()}, {rs()}')(*random.sample(ANY, 2)), lambda: (lambda a, b: f'smlal {a}, {b}, {rs()}, {rs()}')(*random.sample(ANY, 2)),
 lambda: f'sdiv {rd()}, {rs()}, {rs()}', lambda: f'udiv {rd()}, {rs()}, {rs()}',
 # ---- loads and stores around r7
 *[ (lambda op=op, n=n: f'{op} {lo()}, [r7, #{off(5, n)}]') for op, n in [('ldr', 4), ('str', 4), ('ldrb', 1), ('strb', 1), ('ldrh', 2), ('strh', 2)] ],
 *[ (lambda op=op: f'{op} {lo()}, [r7, {R(["r0", "r1", "r2", "r3"])}]') for op in ['ldr', 'str', 'ldrb', 'strb', 'ldrh', 'strh', 'ldrsb', 'ldrsh'] ],
 *[ (lambda op=op: f'{op} {rd()}, [r7, #{imm(12) & ~3}]') for op in ['ldr.w', 'str.w', 'ldrb.w', 'strb.w', 'ldrh.w', 'strh.w', 'ldrsb.w', 'ldrsh.w'] ],
 *[ (lambda op=op: f'{op} {rd()}, [r7, #-{imm(8)}]') for op in ['ldr', 'str', 'ldrb', 'strb', 'ldrh', 'strh', 'ldrsb', 'ldrsh'] ],
 # writeback steps stay multiples of 4: r7 must stay word aligned, because LDM / STM / LDRD / STRD on an unaligned base fault on every ARMv7-M core
 # (ARMv7-M ARM A3.2.1), but Unicorn's model lets them through, so the two would differ for a reason that is not a PinForge bug
 *[ (lambda op=op: f'{op} {rd()}, [r7, #{R(["", "-"])}{imm(6) * 4}]!') for op in ['ldr', 'str', 'ldrb', 'strb', 'ldrh', 'strh', 'ldrsb', 'ldrsh'] ],
 *[ (lambda op=op: f'{op} {rd()}, [r7], #{R(["", "-"])}{imm(6) * 4}') for op in ['ldr', 'str', 'ldrb', 'strb', 'ldrh', 'strh', 'ldrsb', 'ldrsh'] ],
 *[ (lambda op=op: f'{op} {rd()}, [r7, {R(["r0", "r1", "r2", "r3"])}, lsl #{imm(2)}]') for op in ['ldr.w', 'str.w', 'ldrb.w', 'strb.w', 'ldrh.w', 'strh.w', 'ldrsb.w', 'ldrsh.w'] ],
 lambda: (lambda a, b: f'ldrd {a}, {b}, [r7, #{R(["", "-"])}{imm(8) * 4}]')(*random.sample(ANY, 2)),
 lambda: (lambda a, b: f'strd {a}, {b}, [r7, #{R(["", "-"])}{imm(8) * 4}]')(*random.sample(SRC, 2)),
 lambda: (lambda a, b: f'ldrd {a}, {b}, [r7, #{R(["", "-"])}{imm(6) * 4}]!')(*random.sample(ANY, 2)),
 lambda: (lambda a, b: f'strd {a}, {b}, [r7], #{R(["", "-"])}{imm(6) * 4}')(*random.sample(ANY, 2)),
 lambda: 'ldmia r7, {' + ','.join(sorted(random.sample(ANY, random.randrange(1, 6)), key=lambda r: int(r[1:]))) + '}',
 lambda: 'stmia r7, {' + ','.join(sorted(random.sample(SRC, random.randrange(1, 6)), key=lambda r: int(r[1:]))) + '}',
 lambda: 'ldmia.w r7!, {' + ','.join(sorted(random.sample(ANY, random.randrange(1, 6)), key=lambda r: int(r[1:]))) + '}',
 lambda: 'stmia.w r7!, {' + ','.join(sorted(random.sample(ANY, random.randrange(1, 6)), key=lambda r: int(r[1:]))) + '}',
 lambda: 'ldmdb r7!, {' + ','.join(sorted(random.sample(ANY, random.randrange(1, 6)), key=lambda r: int(r[1:]))) + '}',
 lambda: 'stmdb r7!, {' + ','.join(sorted(random.sample(ANY, random.randrange(1, 6)), key=lambda r: int(r[1:]))) + '}',
 lambda: 'push {' + ','.join(sorted(random.sample(LO, random.randrange(1, 5)), key=lambda r: int(r[1:]))) + '}',
 lambda: 'pop {' + ','.join(sorted(random.sample(LO, random.randrange(1, 5)), key=lambda r: int(r[1:]))) + '}',
 lambda: 'push.w {' + ','.join(sorted(random.sample(ANY, random.randrange(2, 6)), key=lambda r: int(r[1:]))) + '}',
 lambda: 'pop.w {' + ','.join(sorted(random.sample(ANY, random.randrange(2, 6)), key=lambda r: int(r[1:]))) + '}',
 # ---- flags, conditions, branches
 lambda: f'it {R(CC)}\n mov{(c:=R(CC))[:0]} {rd()}, {rs()}'.replace('it ', 'it ').replace('\n mov', '\n mov'),
 lambda: (lambda c: f'ite {c}\n add{c} {lo()}, {lo()}, #1\n sub{inv(c)} {lo()}, {lo()}, #1')(R(CC)),
 lambda: (lambda c: f'it {c}\n add{c}.w {rd()}, {rs()}, #{mimm()}')(R(CC)),
 lambda: (lambda c: f'itt {c}\n ldr{c} {lo()}, [r7, #{off(5, 4)}]\n str{c} {lo()}, [r7, #{off(5, 4)}]')(R(CC)),
 lambda: (lambda c: f'it {c}\n movs {lo()}, {lo()}')(R(CC)),     # 16-bit flag-setting forms inside IT do not set flags (assembled as MOV <c>)
 lambda: f'b{R(CC)} 1f\n adds {lo()}, #1\n1:', lambda: f'b{R(CC)}.w 1f\n adds {lo()}, #1\n1:', lambda: f'b 1f\n adds {lo()}, #1\n1:',
 lambda: f'cbz {lo()}, 1f\n adds {lo()}, #1\n1:', lambda: f'cbnz {lo()}, 1f\n adds {lo()}, #1\n1:',
 lambda: f'msr APSR_nzcvq, {rs()}', lambda: f'mrs {rd()}, APSR',
 lambda: 'nop', lambda: 'nop.w', lambda: 'dsb', lambda: 'dmb', lambda: 'isb',
 # ---- table branches, calls, PC-relative, hints, exclusives, stack pointer arithmetic
 lambda: (lambda r: f'and {r}, {r}, #3\n tbb [pc, {r}]\n.byte 2,3,4,5\n adds r0, #1\n adds r1, #1\n adds r2, #1\n adds r3, #1\n')(R(['r4', 'r5'])),
 lambda: (lambda r: f'and {r}, {r}, #3\n tbh [pc, {r}, lsl #1]\n.hword 4,5,6,7\n adds r0, #1\n adds r1, #1\n adds r2, #1\n adds r3, #1\n')(R(['r4', 'r5'])),
 lambda: 'bl 1f\n adds r0, #1\n1:', lambda: f'adr {lo()}, 1f\n nop\n.align 2\n1:',
 lambda: f'ldr {lo()}, 1f\n b 2f\n.align 2\n1: .word {random.getrandbits(32)}\n2:', lambda: f'ldr.w {rd()}, 1f\n b 2f\n.align 2\n1: .word {random.getrandbits(32)}\n2:',
 lambda: f'pld [r7, #{imm(8)}]', lambda: 'clrex',
 lambda: (lambda a, b: f'ldrex {a}, [r7]\n strex {b}, {rs()}, [r7]')(*random.sample(LO, 2)),
 lambda: (lambda a, b: f'ldrexb {a}, [r7]\n strexb {b}, {rs()}, [r7]')(*random.sample(LO, 2)),
 lambda: (lambda a, b: f'ldrexh {a}, [r7]\n strexh {b}, {rs()}, [r7]')(*random.sample(LO, 2)),
 lambda: (lambda b: f'strex {b}, {rs()}, [r7]')(lo()),
 lambda: f'sub sp, #{imm(5) * 4}', lambda: f'add sp, #{imm(5) * 4}', lambda: f'add {lo()}, sp, #{imm(6) * 4}', lambda: f'str {lo()}, [sp, #{imm(4) * 4}]', lambda: f'ldr {lo()}, [sp, #{imm(4) * 4}]',
 lambda: (lambda c: f'itttt {c}\n add{c} {lo()}, #1\n add{c} {lo()}, #2\n add{c} {lo()}, #3\n add{c} {lo()}, #4')(R(CC)),
 lambda: (lambda c: f'itete {c}\n add{c} {lo()}, #1\n add{inv(c)} {lo()}, #2\n add{c} {lo()}, #3\n add{inv(c)} {lo()}, #4')(R(CC)),
 lambda: (lambda c: f'it {c}\n lsl{c}.w {rd()}, {rs()}, {rs()}')(R(CC)), lambda: (lambda c: f'it {c}\n b{c} 1f\n adds {lo()}, #1\n1:')(R(CC)),
]
# ---- Cortex-M4: DSP extension
def s(): return f's{random.randrange(32)}'
def fimm():   # a VMOV.F32 immediate (VFPExpandImm): +-(16..31)/16 x 2^(-3..4)
    return R(['', '-']) + repr((16 + imm(4)) / 16 * 2.0 ** random.randrange(-3, 5))
PAR = [p + o for p in ['s', 'q', 'sh', 'u', 'uq', 'uh'] for o in ['add16', 'asx', 'sax', 'sub16', 'add8', 'sub8']]
M4T = [
 *[ (lambda op=op: f'{op} {rd()}, {rs()}, {rs()}') for op in PAR ],
 *[ (lambda op=op: f'{op} {rd()}, {rs()}, {rs()}') for op in ['qadd', 'qsub', 'qdadd', 'qdsub', 'sel'] ],
 lambda: f'ssat16 {rd()}, #{random.randrange(1, 17)}, {rs()}', lambda: f'usat16 {rd()}, #{random.randrange(0, 16)}, {rs()}',
 *[ (lambda op=op: f'{op} {rd()}, {rs()}' + R(['', ', ror #8', ', ror #16', ', ror #24'])) for op in ['sxtb16', 'uxtb16'] ],
 *[ (lambda op=op: f'{op} {rd()}, {rs()}, {rs()}' + R(['', ', ror #8', ', ror #16', ', ror #24'])) for op in ['sxtab16', 'uxtab16', 'sxtab', 'uxtab', 'sxtah', 'uxtah'] ],
 lambda: f'pkhbt {rd()}, {rs()}, {rs()}' + R(['', f', lsl #{random.randrange(1, 32)}']), lambda: f'pkhtb {rd()}, {rs()}, {rs()}, asr #{random.randrange(1, 33)}',
 *[ (lambda op=op: f'{op} {rd()}, {rs()}, {rs()}') for op in ['smulbb', 'smulbt', 'smultb', 'smultt', 'smuad', 'smuadx', 'smusd', 'smusdx', 'smulwb', 'smulwt', 'smmul', 'smmulr', 'usad8'] ],
 *[ (lambda op=op: f'{op} {rd()}, {rs()}, {rs()}, {rs()}') for op in ['smlabb', 'smlabt', 'smlatb', 'smlatt', 'smlad', 'smladx', 'smlsd', 'smlsdx', 'smlawb', 'smlawt', 'smmla', 'smmlar', 'smmls', 'smmlsr', 'usada8'] ],
 *[ (lambda op=op: (lambda a, b: f'{op} {a}, {b}, {rs()}, {rs()}')(*random.sample(ANY, 2))) for op in ['smlalbb', 'smlalbt', 'smlaltb', 'smlaltt', 'smlald', 'smlaldx', 'smlsld', 'smlsldx', 'umaal', 'smull', 'umlal'] ],
 lambda: f'msr APSR_g, {rs()}', lambda: f'msr APSR_nzcvqg, {rs()}', lambda: f'mrs {rd()}, APSR',
]
FPT = [
 # ---- FPv4-SP
 *[ (lambda op=op: f'{op}.f32 {s()}, {s()}, {s()}') for op in ['vadd', 'vsub', 'vmul', 'vnmul', 'vdiv', 'vmla', 'vmls', 'vnmla', 'vnmls', 'vfma', 'vfms', 'vfnma', 'vfnms'] ],
 *[ (lambda op=op: f'{op}.f32 {s()}, {s()}') for op in ['vsqrt', 'vabs', 'vneg', 'vmov', 'vcmp', 'vcmpe'] ],
 lambda: f'{R(["vcmp", "vcmpe"])}.f32 {s()}, #0', lambda: f'vcmp.f32 {s()}, {s()}\n vmrs APSR_nzcv, fpscr', lambda: f'vmrs APSR_nzcv, fpscr',
 *[ (lambda op=op: f'{op} {s()}, {s()}') for op in ['vcvt.s32.f32', 'vcvt.u32.f32', 'vcvtr.s32.f32', 'vcvtr.u32.f32', 'vcvt.f32.s32', 'vcvt.f32.u32',
     'vcvtb.f16.f32', 'vcvtt.f16.f32', 'vcvtb.f32.f16', 'vcvtt.f32.f16'] ],
 *[ (lambda t=t, n=n: (lambda x: f'vcvt.{t}.f32 {x}, {x}, #{random.randrange(1, n + 1)}')(s())) for t, n in [('s16', 16), ('u16', 16), ('s32', 32), ('u32', 32)] ],
 *[ (lambda t=t, n=n: (lambda x: f'vcvt.f32.{t} {x}, {x}, #{random.randrange(1, n + 1)}')(s())) for t, n in [('s16', 16), ('u16', 16), ('s32', 32), ('u32', 32)] ],
 lambda: f'vmov.f32 {s()}, #{fimm()}',
 lambda: f'vmov {s()}, {rs()}', lambda: f'vmov {rd()}, {s()}',
 lambda: (lambda m: f'vmov s{m}, s{m + 1}, {rs()}, {rs()}')(random.randrange(31)), lambda: (lambda m, a, b: f'vmov {a}, {b}, s{m}, s{m + 1}')(random.randrange(31), *random.sample(ANY, 2)),
 lambda: f'vmov d{random.randrange(16)}, {rs()}, {rs()}', lambda: (lambda a, b: f'vmov {a}, {b}, d{random.randrange(16)}')(*random.sample(ANY, 2)),
 # VMOV Dd[x], Rt / VMOV Rt, Dn[x] (GNU as refuses them for FPv4-SP: raw encodings)
 lambda: (lambda d, x, t: f'.inst.w 0x{((0xEE00 | x << 5 | (d & 15)) << 16) | int(t[1:]) << 12 | 0x0B10 | (d >> 4) << 7:08x}  @ vmov.32 d{d}[{x}], {t}')(random.randrange(16), imm(1), rs()),
 lambda: (lambda d, x, t: f'.inst.w 0x{((0xEE10 | x << 5 | (d & 15)) << 16) | int(t[1:]) << 12 | 0x0B10 | (d >> 4) << 7:08x}  @ vmov.32 {t}, d{d}[{x}]')(random.randrange(16), imm(1), rd()),
 lambda: f'vldr {s()}, [r7, #{R(["", "-"])}{imm(8) * 4}]', lambda: f'vstr {s()}, [r7, #{R(["", "-"])}{imm(8) * 4}]',
 lambda: f'vldr d{random.randrange(16)}, [r7, #{R(["", "-"])}{imm(8) * 4}]', lambda: f'vstr d{random.randrange(16)}, [r7, #{R(["", "-"])}{imm(8) * 4}]',
 lambda: (lambda a, n: f'{R(["vldmia", "vstmia"])} r7{R(["", "!"])}, {{s{a}-s{a + n - 1}}}' if n > 1 else f'{R(["vldmia", "vstmia"])} r7, {{s{a}}}')(*(lambda a: (a, random.randrange(1, min(8, 32 - a) + 1)))(random.randrange(32))),
 lambda: (lambda a, n: f'{R(["vldmdb", "vstmdb"])} r7!, {{s{a}-s{a + n - 1}}}' if n > 1 else f'{R(["vldmdb", "vstmdb"])} r7!, {{s{a}}}')(*(lambda a: (a, random.randrange(1, min(8, 32 - a) + 1)))(random.randrange(32))),
 lambda: (lambda a, n: f'{R(["vldmia", "vstmia"])} r7, {{d{a}-d{a + n - 1}}}' if n > 1 else f'vldmia r7, {{d{a}}}')(*(lambda a: (a, random.randrange(1, min(4, 16 - a) + 1)))(random.randrange(16))),
 lambda: (lambda a, n: f'vpush {{s{a}-s{a + n - 1}}}\n vpop {{s{(b := random.randrange(32 - n + 1))}-s{b + n - 1}}}' if n > 1 else f'vpush {{s{a}}}\n vpop {{s{a}}}')(*(lambda a: (a, random.randrange(1, min(6, 32 - a) + 1)))(random.randrange(32))),
 lambda: f'vmrs {rd()}, fpscr', lambda: f'vmsr fpscr, {rs()}',
 lambda: (lambda c: f'it {c}\n vadd{c}.f32 {s()}, {s()}, {s()}')(R(CC)),
]
if M4: T = FPT if sys.argv[3] == 'm4fp' else T + (M4T + FPT) * 3
def inv(c): return {'eq': 'ne', 'ne': 'eq', 'cs': 'cc', 'cc': 'cs', 'mi': 'pl', 'pl': 'mi', 'vs': 'vc', 'vc': 'vs', 'hi': 'ls', 'ls': 'hi', 'ge': 'lt', 'lt': 'ge', 'gt': 'le', 'le': 'gt'}[c]

def assemble(lines):
    d = tempfile.mkdtemp()
    s, o, b = [os.path.join(d, x) for x in ('t.s', 't.o', 't.bin')]
    pro = ' vmsr fpscr, r11\n' if M4 else ''
    open(s, 'w').write('.syntax unified\n.thumb\n.cpu ' + CPU + '\n' + ('.fpu fpv4-sp-d16\n' if M4 else '') + pro + '\n'.join(' ' + l for l in lines) + '\nend: b end\n')
    r = subprocess.run(['arm-none-eabi-as', '-mcpu=' + CPU, '-mthumb'] + (['-mfpu=fpv4-sp-d16', '-mfloat-abi=hard'] if M4 else []) + [s, '-o', o], capture_output=True, text=True)
    if r.returncode: return None, r.stderr
    subprocess.check_call(['arm-none-eabi-objcopy', '-O', 'binary', '-j', '.text', o, b])
    sym = subprocess.check_output(['arm-none-eabi-nm', o]).decode()
    endaddr = int([l for l in sym.split('\n') if l.endswith(' end')][0].split()[0], 16)
    return open(b, 'rb').read(), endaddr

REGS = [UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3, UC_ARM_REG_R4, UC_ARM_REG_R5, UC_ARM_REG_R6, UC_ARM_REG_R7,
        UC_ARM_REG_R8, UC_ARM_REG_R9, UC_ARM_REG_R10, UC_ARM_REG_R11, UC_ARM_REG_R12, UC_ARM_REG_SP, UC_ARM_REG_LR]
SREGS = [getattr(__import__('unicorn.arm_const', fromlist=['x']), f'UC_ARM_REG_S{i}') for i in range(32)]
def fval():   # a single-precision bit pattern: the special values and the edges of rounding, often
    k = random.randrange(14)
    f2i = lambda f: struct.unpack('<I', struct.pack('<f', f))[0]
    if k == 0: return R([0, 0x80000000, 0x7F800000, 0xFF800000, 0x3F800000, 0xBF800000, 0x7F7FFFFF, 0x00800000, 0x80800000])
    if k == 1: return (random.getrandbits(1) << 31) | 0x7F800000 | random.randrange(1, 1 << 23)                # NaN (quiet or signalling)
    if k == 2: return (random.getrandbits(1) << 31) | random.randrange(1, 1 << 23)                             # subnormal
    if k == 3: return f2i(random.choice([-1, 1]) * random.randrange(0, 1 << random.randrange(1, 33)))         # an integer
    if k == 4: return f2i(random.uniform(-4, 4))
    if k == 5: return (random.getrandbits(1) << 31) | (random.randrange(1, 40) << 23) | random.getrandbits(23)  # tiny normal
    if k == 6: return (random.getrandbits(1) << 31) | (random.randrange(200, 255) << 23) | random.getrandbits(23)  # huge
    if k == 7: return f2i(random.choice([-1, 1]) * (random.randrange(1 << 24) + random.choice([0.5, 0.25, 0.75])) / 2 ** random.randrange(0, 24))  # ties
    return random.getrandbits(32) if k < 10 else f2i(random.uniform(-1e6, 1e6))
cases, bad = [], 0
while len(cases) < N:
    k = random.randrange(1, 7)
    lines = [R(T)() for _ in range(k)]
    code, end = assemble(lines)
    if code is None: bad += 1; continue
    ram = bytes(random.getrandbits(8) for _ in range(0x2000))
    regs = [R([random.getrandbits(32), imm(8), (1 << 31) - imm(4), 0xFFFFFFFF - imm(4), 0, 1]) for _ in range(13)]
    regs[0:4] = [imm(5) * 4 if random.random() < .7 else regs[i] for i in range(4)]     # r0-r3 often small: they are also index registers
    regs[7] = WIN
    flags = random.getrandbits(5) << 27                                                    # N Z C V Q
    if M4:
        flags |= random.getrandbits(4) << 16                                               # GE
        fpscr = (random.getrandbits(4) << 28) | random.getrandbits(5) | (random.getrandbits(1) << 7)
        if random.random() < .5: fpscr |= (random.getrandbits(3) << 24) | (random.getrandbits(2) << 22)   # AHP DN FZ RMode
        regs[11] = fpscr
        sv = [fval() for _ in range(32)]
    uc = Uc(UC_ARCH_ARM, UC_MODE_THUMB | UC_MODE_MCLASS)
    if M4:
        uc.ctl_set_cpu_model(__import__('unicorn.arm_const', fromlist=['x']).UC_CPU_ARM_CORTEX_M4)
    uc.mem_map(0, 0x10000); uc.mem_map(RAM, RAMSZ)
    uc.mem_write(0, code); uc.mem_write(WIN - 0x1000, ram)
    for i, r in enumerate(regs): uc.reg_write(REGS[i], r)
    uc.reg_write(UC_ARM_REG_SP, STK); uc.reg_write(UC_ARM_REG_LR, 0xFFFFFFFF)
    uc.reg_write(UC_ARM_REG_XPSR, flags | (1 << 24))
    if M4:
        uc.reg_write(UC_ARM_REG_APSR_NZCVQG, flags)                                       # the plain XPSR write leaves GE alone
        for i in range(32): uc.reg_write(SREGS[i], sv[i])
    try: uc.emu_start(1, end, count=200)
    except UcError as e: bad += 1; continue
    if uc.reg_read(UC_ARM_REG_PC) != end: bad += 1; continue      # the reference did not reach the end: not a usable case
    out = [uc.reg_read(r) for r in REGS]
    ext = dict(s=sv, xs=[uc.reg_read(SREGS[i]) for i in range(32)], xfpscr=uc.reg_read(UC_ARM_REG_FPSCR)) if M4 else {}
    cases.append(dict(**ext, asm=lines, code=code.hex(), end=end, regs=regs, flags=flags, ram=ram.hex(), xr=out, xpc=uc.reg_read(UC_ARM_REG_PC),
                      xpsr=uc.reg_read(UC_ARM_REG_XPSR) & (0xF80F0000 if M4 else 0xF8000000), xram=uc.mem_read(WIN - 0x1000, 0x2000).hex(), xstk=uc.mem_read(STK - 0x40, 0x40).hex()))
json.dump(dict(WIN=WIN, STK=STK, RAM=RAM, m4=M4, cases=cases), sys.stdout)
print(f'{len(cases)} cases, {bad} skipped', file=sys.stderr)
