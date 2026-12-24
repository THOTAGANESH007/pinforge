.syntax unified
.thumb
.cpu cortex-m4
.fpu fpv4-sp-d16
.text
.globl _start
_start:
vadd.f32 s0, s1, s2
vsub.f32 s3, s4, s31
vmul.f32 s5, s6, s7
vdiv.f32 s8, s9, s10
vnmul.f32 s11, s12, s13
vmla.f32 s0, s1, s2
vmls.f32 s14, s15, s16
vnmla.f32 s17, s18, s19
vnmls.f32 s20, s21, s22
vfma.f32 s23, s24, s25
vfms.f32 s26, s27, s28
vfnma.f32 s29, s30, s31
vfnms.f32 s0, s31, s15
vabs.f32 s0, s1
vneg.f32 s2, s3
vsqrt.f32 s4, s5
vmov.f32 s0, s1
vmov.f32 s0, #1.0
vmov.f32 s0, #-0.5
vmov.f32 s1, #31.0
vmov.f32 s1, #0.125
vmov.f32 s9, #-2.75
vmov s0, r1
vmov r2, s3
vmov s31, lr
vmov s0, s1, r2, r3
vmov r2, r3, s30, s31
vmov d0, r2, r3
vmov r2, r3, d15
vcmp.f32 s0, s1
vcmpe.f32 s0, s1
vcmp.f32 s0, #0.0
vcmpe.f32 s3, #0
vcvt.s32.f32 s0, s1
vcvt.u32.f32 s0, s1
vcvtr.s32.f32 s0, s1
vcvtr.u32.f32 s2, s3
vcvt.f32.s32 s0, s1
vcvt.f32.u32 s0, s1
vcvt.f32.s16 s0, s0, #4
vcvt.f32.u16 s1, s1, #16
vcvt.f32.s32 s2, s2, #1
vcvt.f32.u32 s3, s3, #32
vcvt.s16.f32 s0, s0, #4
vcvt.u16.f32 s0, s0, #7
vcvt.s32.f32 s0, s0, #5
vcvt.u32.f32 s0, s0, #31
vcvtb.f32.f16 s0, s1
vcvtt.f32.f16 s0, s1
vcvtb.f16.f32 s0, s1
vcvtt.f16.f32 s4, s9
vldr s0, [r0]
vldr s1, [r0, #4]
vldr s2, [r0, #-8]
vldr s3, [sp, #1020]
vldr d0, [r1, #8]
vldr d15, [r1, #-1020]
vstr s0, [sp, #4]
vstr s31, [r0, #-4]
vstr d1, [r2]
vldr s5, lit
vldr d2, lit
vldmia r0!, {s0-s3}
vldmia r0, {s4}
vldmdb r1!, {s0-s1}
vstmia r0!, {s0-s7}
vstmdb r2!, {s16-s31}
vpush {s16-s20}
vpop {s16-s20}
vpush {d8-d9}
vpop {d8}
vldmia r0, {d0-d3}
vstmia r0!, {d4}
vstmia sp, {s0}
vldmia sp!, {s1-s2}
vmrs r0, fpscr
vmrs APSR_nzcv, fpscr
vmsr fpscr, r1
vmrs lr, fpscr
it eq
vmoveq.f32 s0, s1
ite gt
vaddgt.f32 s0, s1, s2
vldrle s3, [r0]
it ne
vmrsne APSR_nzcv, fpscr
.inst.w 0xee001b10
.inst.w 0xee201b10
.inst.w 0xee101b10
.inst.w 0xee301b10
.inst.w 0xee0f1b90
sadd16 r0, r1, r2
sasx r0, r1, r2
ssax r0, r1, r2
ssub16 r0, r1, r2
sadd8 r0, r1, r2
ssub8 r0, r1, r2
qadd16 r0, r1, r2
qasx r0, r1, r2
qsax r0, r1, r2
qsub16 r0, r1, r2
qadd8 r0, r1, r2
qsub8 r0, r1, r2
shadd16 r0, r1, r2
shasx r0, r1, r2
shsax r0, r1, r2
shsub16 r0, r1, r2
shadd8 r0, r1, r2
shsub8 r0, r1, r2
uadd16 r0, r1, r2
uasx r0, r1, r2
usax r0, r1, r2
usub16 r0, r1, r2
uadd8 r0, r1, r2
usub8 r0, r1, r2
uqadd16 r0, r1, r2
uqasx r0, r1, r2
uqsax r0, r1, r2
uqsub16 r0, r1, r2
uqadd8 r0, r1, r2
uqsub8 r0, r1, r2
uhadd16 r0, r1, r2
uhasx r0, r1, r2
uhsax r0, r1, r2
uhsub16 r0, r1, r2
uhadd8 r0, r1, r2
uhsub8 r0, r1, r2
qadd r0, r1, r2
qdadd r3, r4, r5
qsub r6, r7, r8
qdsub r9, sl, fp
sel ip, lr, r0
sxtb16 r0, r1
sxtb16 r0, r1, ror #8
uxtb16 r2, r3, ror #24
sxtab16 r0, r1, r2
uxtab16 r0, r1, r2, ror #16
pkhbt r0, r1, r2
pkhbt r0, r1, r2, lsl #8
pkhtb r0, r1, r2, asr #8
pkhtb r0, r1, r2, asr #32
ssat16 r0, #8, r1
usat16 r0, #7, r1
ssat16 r0, #16, r1
usat16 r0, #0, r1
smlabb r0, r1, r2, r3
smlabt r0, r1, r2, r3
smlatb r0, r1, r2, r3
smlatt r0, r1, r2, r3
smulbb r0, r1, r2
smulbt r0, r1, r2
smultb r0, r1, r2
smultt r0, r1, r2
smlad r0, r1, r2, r3
smladx r0, r1, r2, r3
smuad r0, r1, r2
smuadx r0, r1, r2
smlsd r0, r1, r2, r3
smlsdx r0, r1, r2, r3
smusd r0, r1, r2
smusdx r0, r1, r2
smlawb r0, r1, r2, r3
smlawt r0, r1, r2, r3
smulwb r0, r1, r2
smulwt r0, r1, r2
smmla r0, r1, r2, r3
smmlar r0, r1, r2, r3
smmul r0, r1, r2
smmulr r0, r1, r2
smmls r0, r1, r2, r3
smmlsr r0, r1, r2, r3
usad8 r0, r1, r2
usada8 r0, r1, r2, r3
smlalbb r0, r1, r2, r3
smlalbt r0, r1, r2, r3
smlaltb r0, r1, r2, r3
smlaltt r0, r1, r2, r3
smlald r0, r1, r2, r3
smlaldx r0, r1, r2, r3
smlsld r0, r1, r2, r3
smlsldx r0, r1, r2, r3
umaal r0, r1, r2, r3
it eq
qadd16eq r0, r1, r2
it ne
smlabbne r4, r5, r6, r7
bx lr
.align 2
lit: .word 0x3f800000, 0x40000000
