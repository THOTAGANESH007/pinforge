.syntax unified
.cpu cortex-m3
.thumb
.global _start
_start:
 lsls r0,r1,#3; lsrs r2,r3,#32; asrs r4,r5,#1; movs r0,r1
 adds r0,r1,r2; subs r3,r4,r5; adds r0,r1,#7; subs r2,r3,#1
 movs r7,#255; cmp r1,#3; adds r2,#200; subs r3,#5
 ands r0,r1; eors r2,r3; lsls r4,r5; lsrs r6,r7; asrs r0,r1; adcs r2,r3; sbcs r4,r5; rors r6,r7
 tst r0,r1; negs r2,r3; cmp r4,r5; cmn r6,r7; orrs r0,r1; muls r2,r3,r2; bics r4,r5; mvns r6,r7
 add r8,r9; cmp r10,r11; mov r12,sp; bx lr; blx r3
 ldr r0,[pc,#16]; str r1,[r2,r3]; strh r1,[r2,r3]; strb r1,[r2,r3]; ldrsb r1,[r2,r3]; ldr r1,[r2,r3]; ldrh r1,[r2,r3]; ldrb r1,[r2,r3]; ldrsh r1,[r2,r3]
 str r0,[r1,#124]; ldr r0,[r1,#0]; strb r0,[r1,#31]; ldrb r0,[r1,#1]; strh r0,[r1,#62]; ldrh r0,[r1,#2]
 str r0,[sp,#1020]; ldr r1,[sp,#4]; adr r2, lbl; add r3,sp,#1020; add sp,#508; sub sp,#4
 cbz r0, lbl; cbnz r1, lbl
 sxth r0,r1; sxtb r2,r3; uxth r4,r5; uxtb r6,r7
 push {r0,r4-r7,lr}; pop {r1,r2,pc}; cpsie i; cpsid i; cpsie f; cpsid if
 rev r0,r1; rev16 r2,r3; revsh r4,r5
 bkpt 0x12; nop; yield; wfe; wfi; sev
 stmia r0!,{r1,r2}; ldmia r1!,{r2,r3}; ldmia r1,{r1,r2}
 beq lbl; bne lbl; bhi lbl; b lbl; svc 5; udf #3
 itte eq; moveq r0,r1; addeq r1,r2; subne r3,#1
 itett gt; addgt r0,r1,r2; lslle r1,r2,#3; mulgt r3,r4; bxgt lr

 .align 2
lbl:
 .word 0
 ldm.w r0!,{r1,r2,r8}; stm.w r1,{r2,r9}; stmdb sp!,{r4-r11,lr}; ldmdb r2,{r3,r4}; ldmia.w sp!,{r4-r11,pc}
 strex r0,r1,[r2,#8]; ldrex r3,[r4]; strexb r0,r1,[r2]; strexh r0,r1,[r2]; ldrexb r1,[r2]; ldrexh r1,[r2]
 tbb [r0,r1]; tbh [r2,r3,lsl #1]
 strd r0,r1,[r2,#-8]; ldrd r2,r3,[r4],#16; ldrd r4,r5,[r6,#8]!; ldrd r6,r7,[r8]; ldrd r0,r1,lbl2
 and.w r0,r1,r2,lsl #3; tst.w r1,r2,lsr #5; bic r3,r4,r5,asr #2; orr r6,r7,r8,ror #4; orrs.w r6,r7,r8,rrx; mov.w r1,r2; lsls.w r1,r2,#1; lsr.w r3,r4,#2; asr.w r5,r6,#3; ror r7,r8,#4; rrx r9,r10
 orn r0,r1,r2; mvn.w r3,r4,lsl #2; eor.w r5,r6,r7; teq r8,r9; add.w r0,r1,r2,lsl #2; cmn.w r1,r2; adc.w r3,r4,r5; sbcs.w r6,r7,r8; sub.w r9,r10,r11; cmp.w r12,lr; rsb r0,r1,r2,asr #3
 and r0,r1,#0xff; tst r2,#0x100; bic r3,r4,#0xff00ff00; orr r5,r6,#0x80000000; mov.w r7,#0x12; orn r8,r9,#1; mvn r10,#0; eor r11,r12,#3; teq r0,#4; add.w r1,r2,#0x400; cmn r3,#1; adc r4,r5,#2; sbc r6,r7,#8; sub.w r8,r9,#16; cmp r10,#0x7f000000; rsb r11,r12,#0
 addw r0,r1,#4095; addw r2,pc,#8; subw r3,r4,#1; movw r5,#0xffff; movt r6,#0x1234
 ssat r0,#8,r1; ssat r2,#16,r3,lsl #4; usat r4,#7,r5,asr #2; sbfx r0,r1,#3,#5; ubfx r2,r3,#0,#8; bfi r4,r5,#8,#4; bfc r6,#16,#16
 beq.w lbl2; b.w lbl2; bl lbl2
 msr APSR_nzcvq,r0; msr PRIMASK,r1; msr BASEPRI,r2; msr BASEPRI_MAX,r3; msr FAULTMASK,r4; msr CONTROL,r5; msr MSP,r6; msr PSP,r7
 mrs r0,APSR; mrs r1,IPSR; mrs r2,EPSR; mrs r3,PRIMASK; mrs r4,CONTROL; mrs r5,xpsr
 nop.w; yield.w; wfe.w; wfi.w; sev.w; clrex; dsb sy; dmb sy; isb sy; dsb #7
 strb.w r0,[r1,#4095]; strh.w r2,[r3,#2]; str.w r4,[r5]; strb r0,[r1,#-12]; strh r2,[r3],#4; str r4,[r5,#8]!; str r6,[sp,#-4]!; strt r7,[r8,#4]; str.w r0,[r1,r2,lsl #2]; strb.w r3,[r4,r5]
 ldrb.w r0,[r1,#4095]; ldrsb.w r2,[r3,#1]; ldrh.w r4,[r5]; ldrsh.w r6,[r7,#6]; ldr.w r8,[r9,#100]; ldr r0,[r1,#-4]; ldrb r2,[r3],#1; ldrsh r4,[r5,#-2]!; ldrbt r6,[r7,#1]; ldr.w r0,[r1,r2,lsl #1]; ldrsb.w r3,[r4,r5]; ldr.w pc,[r0,#4]; ldr.w r0,lbl2; ldrb.w r1,lbl2; ldrsh.w r2,lbl2
 pld [r0,#8]; pld [r1]; pli [r2,#4]
 lsl.w r0,r1,r2; lsrs.w r3,r4,r5; asr.w r6,r7,r8; ror.w r9,r10,r11
 sxth.w r0,r1; sxtb.w r2,r3,ror #8; uxth.w r4,r5,ror #16; uxtb.w r6,r7,ror #24
 rev.w r0,r8; rev16.w r1,r9; rbit r2,r3; revsh.w r4,r10; clz r5,r6
 mul r0,r1,r8; mla r2,r3,r4,r5; mls r6,r7,r8,r9; smull r0,r1,r2,r3; umull r4,r5,r6,r7; smlal r8,r9,r10,r11; umlal r0,r1,r2,r3; sdiv r4,r5,r6; udiv r7,r8,r9
 ite ne; movne.w r0,#1; moveq.w r0,#2
 .align 2
lbl2: .word 0
