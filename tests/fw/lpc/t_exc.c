#include <stdint.h>
#include <stddef.h>
#include "lpc17xx.h"
/* Cortex-M3 exceptions and system registers, ARMv7-M behaviour (13 Dec 2026). Every result goes to res[n]; the expected values are in
   tests/t_core_exc.js. Fault handlers record what happened, then skip the faulting instruction (or return to the caller after a bad branch). */
_Static_assert(offsetof(SCB_Type, VTOR) == 0x08 && offsetof(SCB_Type, SHP) == 0x18 && offsetof(SCB_Type, CFSR) == 0x28 && offsetof(SCB_Type, ISAR) == 0x60, "SCB layout");
_Static_assert(offsetof(NVIC_Type, ICER) == 0x80 && offsetof(NVIC_Type, IABR) == 0x200 && offsetof(NVIC_Type, IP) == 0x300 && offsetof(NVIC_Type, STIR) == 0xE00, "NVIC layout");

volatile uint32_t res[100];
volatile uint32_t f_n, f_kind, f_cfsr, f_hfsr, f_bfar, f_mmfar, f_pc, f_exc_ret, f_noskip;
#define R(n, v) (res[n] = (uint32_t)(v))
#define ENA_ALL (SCB_SHCSR_MEMFAULTENA | SCB_SHCSR_BUSFAULTENA | SCB_SHCSR_USGFAULTENA)

__attribute__((used)) void fault_common(uint32_t *fr, uint32_t kind, uint32_t exc_return) {
  uint32_t c = SCB->CFSR, h = SCB->HFSR;
  f_n++; f_kind = kind; f_cfsr = c; f_hfsr = h; f_bfar = SCB->BFAR; f_mmfar = SCB->MMFAR; f_pc = fr[6]; f_exc_ret = exc_return;
  if (c & (SCB_CFSR_INVSTATE | SCB_CFSR_IACCVIOL | SCB_CFSR_IBUSERR)) { fr[6] = fr[5] & ~1u; fr[7] |= 1u << 24; }   /* bad branch target: back to the caller */
  else if (!f_noskip && !(c & (SCB_CFSR_IMPRECISERR | SCB_CFSR_STKERR | SCB_CFSR_UNSTKERR))) { uint16_t i = *(uint16_t *)fr[6]; fr[6] += (i >> 11) >= 0x1D ? 4 : 2; }
  f_noskip = 0; SCB->CFSR = c; SCB->HFSR = h; SCB->DFSR = SCB->DFSR;
}
#define ENTRY(name, k) __attribute__((naked)) void name(void) { __asm volatile("tst lr, #4\n ite eq\n mrseq r0, msp\n mrsne r0, psp\n movs r1, #" #k "\n mov r2, lr\n b fault_common"); }
ENTRY(HardFault_Handler, 3) ENTRY(MemManage_Handler, 4) ENTRY(BusFault_Handler, 5) ENTRY(UsageFault_Handler, 6)

/* SVC: r0 is the argument; the SVC number is in the instruction before the stacked PC */
volatile uint32_t svc_n, svc_arg, svc_num, svc_ipsr, svc_exc_ret, svc_frame, svc_nest, svc_drop_npriv;
__attribute__((used)) void svc_c(uint32_t *fr, uint32_t er) {
  svc_n++; svc_arg = fr[0]; svc_num = *(uint8_t *)(fr[6] - 2); svc_ipsr = __get_IPSR(); svc_exc_ret = er; svc_frame = (uint32_t)fr;
  if (svc_drop_npriv) { __set_CONTROL(__get_CONTROL() & ~1u); svc_drop_npriv = 0; }
  if (svc_nest) { svc_nest = 0; f_noskip = 1; __asm volatile("svc #9"); }      /* an SVC inside the SVC handler cannot pre-empt: HardFault */
}
__attribute__((naked)) void SVC_Handler(void) { __asm volatile("tst lr, #4\n ite eq\n mrseq r0, msp\n mrsne r0, psp\n mov r1, lr\n push {r4, lr}\n bl svc_c\n pop {r4, pc}"); }

volatile uint32_t pendsv_n, pendsv_icsr, alt_n;
void PendSV_Handler(void) { pendsv_n++; pendsv_icsr = SCB->ICSR; }
void alt_pendsv(void) { alt_n++; }

/* two interrupt lines that no hardware drives here: QEI (31) and MCPWM (30), triggered by software through STIR */
volatile uint32_t a_n, b_n, b_inside_a, a_active, order[8], on;
void QEI_IRQHandler(void) { a_n++; a_active = NVIC_GetActive(QEI_IRQn); NVIC->STIR = MCPWM_IRQn; __DSB(); __ISB(); for (volatile int i = 0; i < 10; i++) { } b_inside_a = b_n; order[on++ & 7] = 31; }
void MCPWM_IRQHandler(void) { b_n++; order[on++ & 7] = 30; }

volatile uint32_t tick, after_wfi;
void SysTick_Handler(void) { tick++; if (tick >= 3) SCB->SCR &= ~SCB_SCR_SLEEPONEXIT; }

static void ok_func(void) { res[99]++; }
static uint32_t psp_stack[64] __attribute__((aligned(8)));
static uint32_t vt[64] __attribute__((aligned(256)));
static uint8_t buf[16] __attribute__((aligned(4))) = { 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16 };

int main(void) {
  uint32_t n0;
  /* ---- identification and reset values */
  R(1, SCB->CPUID); R(2, SCB->AIRCR); R(3, SCB->CCR); R(4, SCB->PFR[0]); R(5, SCB->ISAR[0]); R(6, SCB->VTOR); R(7, SCB->SHCSR); R(8, __get_CONTROL());

  /* ---- BusFault: precise read, enabled / escalated; imprecise write */
  SCB->SHCSR = ENA_ALL;
  n0 = f_n; (void)*(volatile uint32_t *)0x60000000; R(10, f_n - n0); R(11, f_kind); R(12, f_cfsr); R(13, f_bfar); R(14, f_exc_ret);
  SCB->SHCSR = 0;
  n0 = f_n; (void)*(volatile uint32_t *)0x60000000; R(15, f_n - n0); R(16, f_kind); R(17, f_hfsr); R(18, f_cfsr);
  SCB->SHCSR = ENA_ALL;
  n0 = f_n; *(volatile uint32_t *)0x60000004 = 1; __DSB(); __ISB(); __NOP(); __NOP(); R(19, f_n - n0); R(20, f_kind); R(21, f_cfsr);

  /* ---- UsageFault: UDF, divide by zero, unaligned, INVSTATE; MemManage: execute-never; HardFault: BKPT */
  n0 = f_n; __asm volatile("udf #7"); R(22, f_n - n0); R(23, f_kind); R(24, f_cfsr);
  { volatile int a = 5, b = 0, q;
    SCB->CCR |= SCB_CCR_DIV_0_TRP; n0 = f_n; q = a / b; R(25, f_n - n0); R(26, f_cfsr);
    SCB->CCR &= ~SCB_CCR_DIV_0_TRP; n0 = f_n; q = a / b; R(27, f_n - n0); R(28, q); }
  { volatile uint32_t *p = (volatile uint32_t *)(buf + 1), v;
    SCB->CCR |= SCB_CCR_UNALIGN_TRP; n0 = f_n; v = *p; R(29, f_n - n0); R(30, f_cfsr);
    SCB->CCR &= ~SCB_CCR_UNALIGN_TRP; n0 = f_n; v = *p; R(31, f_n - n0); R(32, v);
    uint32_t lo, hi; n0 = f_n; __asm volatile("ldrd %0, %1, [%2]" : "=r"(lo), "=r"(hi) : "r"(buf + 2)); R(33, f_n - n0); R(34, f_cfsr); }
  { void (*fp)(void) = (void (*)(void))((uint32_t)ok_func & ~1u); n0 = f_n; fp(); R(35, f_n - n0); R(36, f_cfsr); R(37, f_kind); R(38, res[99]); }
  { void (*fp)(void) = (void (*)(void))0x40000001u; n0 = f_n; fp(); R(39, f_n - n0); R(40, f_kind); R(41, f_cfsr); }
  n0 = f_n; __asm volatile("bkpt #1"); R(42, f_n - n0); R(43, f_kind); R(44, f_hfsr);

  /* ---- SVC, SVC inside its own handler (HardFault) */
  { register uint32_t r0 __asm("r0") = 0x1234; __asm volatile("svc #5" : "+r"(r0)); }
  R(45, svc_n); R(46, svc_arg); R(47, svc_num); R(48, svc_ipsr); R(49, svc_exc_ret);
  svc_nest = 1; n0 = f_n; __asm volatile("svc #6"); R(50, f_n - n0); R(51, f_kind); R(52, f_hfsr);

  /* ---- PendSV through ICSR; inside: VECTACTIVE 14, RETTOBASE */
  NVIC_SetPriority(PendSV_IRQn, 31); SCB->ICSR = SCB_ICSR_PENDSVSET; __DSB(); __ISB();
  R(53, pendsv_n); R(54, pendsv_icsr & 0x1FF); R(55, (pendsv_icsr >> 11) & 1);

  /* ---- STIR, ISPR, VECTPENDING, ISRPENDING with PRIMASK; IABR inside the handler */
  NVIC_SetPriority(QEI_IRQn, 4); NVIC_SetPriority(MCPWM_IRQn, 2); NVIC_EnableIRQ(QEI_IRQn); NVIC_EnableIRQ(MCPWM_IRQn);
  __disable_irq(); NVIC->STIR = QEI_IRQn; __DSB();
  R(56, NVIC_GetPendingIRQ(QEI_IRQn)); R(57, a_n); R(58, (SCB->ICSR >> 12) & 0x1FF); R(59, (SCB->ICSR >> 22) & 1);
  /* ---- priority grouping 5: group = bits 7:6, both are in group 0, so MCPWM (sub 2) cannot pre-empt QEI (sub 4) */
  NVIC_SetPriorityGrouping(5); R(60, NVIC_GetPriorityGrouping()); R(61, SCB->AIRCR >> 16);
  __enable_irq(); __DSB(); __ISB(); for (volatile int i = 0; i < 50; i++) { }
  R(62, a_n); R(63, a_active); R(64, b_inside_a); R(65, b_n); R(66, order[0]); R(67, order[1]);
  /* ---- grouping 2: every bit is group priority, MCPWM (2) pre-empts QEI (4) */
  NVIC_SetPriorityGrouping(2); on = 0; NVIC->STIR = QEI_IRQn; __DSB(); __ISB(); for (volatile int i = 0; i < 50; i++) { }
  R(68, b_inside_a); R(69, order[0]); R(70, order[1]);

  /* ---- BASEPRI, BASEPRI_MAX, FAULTMASK */
  __set_BASEPRI(4 << 3); n0 = a_n; NVIC->STIR = QEI_IRQn; __DSB(); __ISB(); R(71, a_n - n0);   /* priority 4 is held off by BASEPRI 4 */
  __set_BASEPRI(5 << 3); __DSB(); __ISB(); R(72, a_n - n0);                                       /* BASEPRI 5 lets priority 4 in */
  __set_BASEPRI(0); __set_BASEPRI_MAX(8 << 3); __set_BASEPRI_MAX(12 << 3); R(73, __get_BASEPRI() >> 3); __set_BASEPRI_MAX(6 << 3); R(74, __get_BASEPRI() >> 3); __set_BASEPRI(0);
  __set_FAULTMASK(1); n0 = b_n; NVIC->STIR = MCPWM_IRQn; __DSB(); __ISB(); R(75, b_n - n0); R(76, __get_FAULTMASK()); __set_FAULTMASK(0); __DSB(); __ISB(); R(77, b_n - n0);

  /* ---- process stack: thread mode on PSP, SVC from there (EXC_RETURN 0xFFFFFFFD, frame on the PSP), MSP unchanged */
  { uint32_t msp0 = __get_MSP(); __set_PSP((uint32_t)&psp_stack[64]); __set_CONTROL(2);
    R(78, __get_CONTROL()); register uint32_t r0 __asm("r0") = 0x55; __asm volatile("svc #7" : "+r"(r0));
    R(79, svc_exc_ret); R(80, svc_frame >= (uint32_t)psp_stack && svc_frame < (uint32_t)&psp_stack[64]); R(81, __get_CONTROL());
    __set_CONTROL(0); R(82, __get_MSP() == msp0 || __get_MSP() + 8 >= msp0); }

  /* ---- unprivileged thread: NVIC write is a BusFault, MSR PRIMASK is ignored; an SVC handler makes it privileged again */
  __set_CONTROL(1); n0 = f_n; NVIC->ISER[0] = 1u << 30; R(83, f_n - n0); R(84, f_kind); R(85, f_bfar);
  __set_PRIMASK(1); R(86, __get_PRIMASK()); svc_drop_npriv = 1; __asm volatile("svc #8"); R(87, __get_CONTROL());

  /* ---- VTOR: a copy of the vector table in RAM with another PendSV handler */
  for (int i = 0; i < 64; i++) vt[i] = ((uint32_t *)0)[i];
  vt[14] = (uint32_t)alt_pendsv; SCB->VTOR = (uint32_t)vt; R(88, SCB->VTOR == (uint32_t)vt);
  n0 = pendsv_n; SCB->ICSR = SCB_ICSR_PENDSVSET; __DSB(); __ISB(); R(89, alt_n); R(90, pendsv_n - n0); SCB->VTOR = 0;

  /* ---- sleep: WFI wakes for SysTick; with PRIMASK the interrupt wakes WFI but is not taken; WFE / SEV; SLEEPONEXIT */
  SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
  { uint32_t t = tick; __WFI(); R(91, tick - t);
    __disable_irq(); t = tick; __WFI(); R(92, tick - t); R(93, (SCB->ICSR >> 26) & 1); __enable_irq(); __DSB(); __ISB(); R(94, tick - t);
    __SEV(); t = tick; __WFE(); R(95, tick - t); __WFE(); R(96, tick - t > 0); }
  tick = 0; SCB->SCR |= SCB_SCR_SLEEPONEXIT; __WFI(); after_wfi = tick; R(97, after_wfi);
  SysTick->CTRL = 0;
  R(0, 0xC0DE);
  for (;;) { }
}
