@ Cortex-M4F core test (tests/t_m4core.js): the FPU switched off (UsageFault NOCP), exception entry and return with the
@ floating-point context (ARMv7-M ARM B1.5.6-B1.5.8): the extended frame, EXC_RETURN 0xFFFFFFE9 / E1, lazy stacking
@ (FPCCR.LSPACT, FPCAR), FPCCR.LSPEN = 0, CONTROL.FPCA, FPDSCR, and nested handlers that both use the FPU.
@ Results go to RAM: RES (thread side), RES2 (handler side). Vector slot 7 holds the address of `done`.
.syntax unified
.thumb
.cpu cortex-m4
.fpu fpv4-sp-d16
.equ RES,    0x20000000
.equ RES2,   0x20000200
.equ MODE,   0x20000800
.equ SHCSR,  0xE000ED24
.equ CFSR,   0xE000ED28
.equ CPACR,  0xE000ED88
.equ FPCCR,  0xE000EF34
.equ FPCAR,  0xE000EF38
.equ FPDSCR, 0xE000EF3C
.equ ICSR,   0xE000ED04
.equ SHPR3,  0xE000ED20
.section .text
vectors:
 .word 0x20008000, reset + 1, fault + 1, fault + 1, fault + 1, fault + 1, usage + 1, done + 1
 .word 0, 0, 0, fault + 1, 0, 0, pendsv + 1, systick + 1
.macro pend
 ldr r0, =ICSR
 mov r1, #(1 << 28)
 str r1, [r0]
 dsb
 isb
.endm
.macro setmode m
 movs r0, #\m
 ldr r1, =MODE
 str r0, [r1]
.endm
reset:
 ldr r6, =RES
 ldr r0, =SHCSR                     @ UsageFault on
 ldr r1, [r0]
 orr r1, r1, #(1 << 18)
 str r1, [r0]
 @ 1. the FPU is off: NOCP; the handler turns it on and the instruction runs again
 vadd.f32 s0, s0, s0
 movs r0, #1
 str r0, [r6, #8]
 @ 2. lazy stacking (the default): the handler's first FP instruction saves the thread's S0-S15 and FPSCR
 ldr r0, =FPDSCR                    @ handlers start in round towards zero
 mov r1, #0x00C00000
 str r1, [r0]
 adr r0, tbl
 vldmia r0, {s0-s15}
 ldr r0, =0x20400013
 vmsr fpscr, r0
 setmode 1
 mov r5, sp
 str r5, [r6, #12]
 pend
 mov r5, sp
 str r5, [r6, #16]
 add r0, r6, #0x100
 vstmia r0, {s0-s15}
 vmrs r0, fpscr
 str r0, [r6, #20]
 mrs r0, control
 str r0, [r6, #24]
 @ 3. a handler that does not use the FPU: nothing saved, LSPACT cleared on return
 ldr r0, =0x22222222
 vmov s0, r0
 setmode 0
 pend
 vmov r0, s0
 str r0, [r6, #28]
 ldr r0, =FPCCR
 ldr r0, [r0]
 str r0, [r6, #32]
 @ 4. FPCCR.LSPEN = 0: S0-S15 and FPSCR saved at entry
 ldr r0, =FPCCR
 mov r1, #0x80000000
 str r1, [r0]
 ldr r0, =0x33333333
 vmov s0, r0
 setmode 2
 pend
 vmov r0, s0
 str r0, [r6, #36]
 @ 5. CONTROL.FPCA = 0: the basic frame and EXC_RETURN 0xFFFFFFF9
 mrs r0, control
 bic r0, r0, #4
 msr control, r0
 isb
 setmode 4
 pend
 @ 6. nested: PendSV (low priority) uses the FPU, then SysTick (high priority) pre-empts it and uses the FPU too
 ldr r0, =FPCCR
 mov r1, #0xC0000000
 str r1, [r0]
 ldr r0, =SHPR3
 mov r1, #0x00F00000
 str r1, [r0]
 ldr r0, =0x44444444
 vmov s0, r0
 setmode 3
 pend
 vmov r0, s0
 str r0, [r6, #40]
 vmov r0, s7
 str r0, [r6, #44]
done:
 b done
.align 2
tbl:
 .word 0x11111111, 0x3F800001, 0x40000002, 0x40400003, 0x40800004, 0x40A00005, 0x40C00006, 0x40E00007
 .word 0x41000008, 0x41100009, 0x4120000A, 0x4130000B, 0x4140000C, 0x4150000D, 0x4160000E, 0x4170000F
usage:
 ldr r0, =CFSR
 ldr r1, [r0]
 str r1, [r6, #0]
 str r1, [r0]
 str lr, [r6, #4]
 ldr r0, =CPACR
 mov r1, #0x00F00000
 str r1, [r0]
 dsb
 isb
 bx lr
fault:
 b fault
@ PendSV: records what the core did, by mode (0 no FP, 1 lazy, 2 LSPEN = 0, 3 nested, 4 basic frame)
pendsv:
 ldr r1, =MODE
 ldr r1, [r1]
 ldr r2, =RES2
 lsl r3, r1, #7                     @ each mode its own 128 bytes
 add r2, r2, r3
 str lr, [r2, #0]
 ldr r0, =FPCCR
 ldr r0, [r0]
 str r0, [r2, #4]
 ldr r0, =FPCAR
 ldr r0, [r0]
 str r0, [r2, #8]
 mrs r0, control
 str r0, [r2, #12]
 mrs r0, msp
 str r0, [r2, #16]
 ldr r0, [r0, #0x20]                @ the frame's S0 slot
 str r0, [r2, #20]
 cmp r1, #0
 beq 9f
 cmp r1, #4
 beq 9f
 vmov.f32 s0, #2.0                  @ the handler's first FP instruction
 mrs r0, msp
 ldr r0, [r0, #0x20]
 str r0, [r2, #24]
 ldr r0, =FPCCR
 ldr r0, [r0]
 str r0, [r2, #28]
 mrs r0, control
 str r0, [r2, #32]
 vmrs r0, fpscr
 str r0, [r2, #36]
 vmov.f32 s15, #3.0
 vmov.f32 s7, #-1.0
 movs r0, #0
 vmsr fpscr, r0
 cmp r1, #3
 bne 9f
 ldr r0, =ICSR                      @ SysTick pending: it pre-empts right here
 mov r3, #(1 << 26)
 str r3, [r0]
 dsb
 isb
 vmov r0, s7
 str r0, [r2, #44]
 vmov r0, s0
 str r0, [r2, #48]
9:
 bx lr
systick:
 ldr r2, =RES2 + 0x300
 str lr, [r2, #52]
 ldr r0, =FPCCR
 ldr r0, [r0]
 str r0, [r2, #56]
 ldr r0, =FPCAR
 ldr r0, [r0]
 str r0, [r2, #60]
 vmov.f32 s7, #5.0
 vmov.f32 s0, #6.0
 ldr r0, =FPCAR
 ldr r0, [r0]
 ldr r1, [r0, #28]                  @ PendSV's S7, saved by the lazy preservation
 str r1, [r2, #64]
 bx lr
.ltorg
