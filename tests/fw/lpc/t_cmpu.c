#include <stdint.h>
#include "lpc17xx.h"
/* The Cortex-M3 MPU of the LPC1768 (ARMv7-M B3.5, UM10360 34.4.5), 25 Dec 2026. Every result goes to res[n]; the expected values are in
   tests/t_cmpu.js. The fault handlers record what happened and skip the faulting instruction (or return to the caller after a bad fetch). */
#define MPU_TYPE (*(volatile uint32_t *)0xE000ED90)
#define MPU_CTRL (*(volatile uint32_t *)0xE000ED94)
#define MPU_RNR  (*(volatile uint32_t *)0xE000ED98)
#define MPU_RBAR (*(volatile uint32_t *)0xE000ED9C)
#define MPU_RASR (*(volatile uint32_t *)0xE000EDA0)
#define MPU_RBAR_A1 (*(volatile uint32_t *)0xE000EDA4)
#define MPU_RASR_A1 (*(volatile uint32_t *)0xE000EDA8)
#define AP(x)   ((uint32_t)(x) << 24)
#define SIZE(x) ((uint32_t)(x) << 1)        /* region size 2^(x+1) bytes */
#define XN      (1u << 28)
#define SRD(x)  ((uint32_t)(x) << 8)

volatile uint32_t res[64];
volatile uint32_t f_n, f_kind, f_cfsr, f_hfsr, f_mmfar, f_pc;
#define R(n, v) (res[n] = (uint32_t)(v))

__attribute__((used)) void fault_common(uint32_t *fr, uint32_t kind) {
  uint32_t c = SCB->CFSR, h = SCB->HFSR;
  f_n++; f_kind = kind; f_cfsr = c; f_hfsr = h; f_mmfar = SCB->MMFAR; f_pc = fr[6];
  if (c & SCB_CFSR_IACCVIOL) { fr[6] = fr[5] & ~1u; fr[7] |= 1u << 24; }    /* a fetch the MPU refused: back to the caller */
  else { uint16_t i = *(uint16_t *)fr[6]; fr[6] += (i >> 11) >= 0x1D ? 4 : 2; }   /* skip the faulting load / store */
  SCB->CFSR = c; SCB->HFSR = h;
}
#define ENTRY(name, k) __attribute__((naked)) void name(void) { __asm volatile("tst lr, #4\n ite eq\n mrseq r0, msp\n mrsne r0, psp\n movs r1, #" #k "\n push {r4, lr}\n bl fault_common\n pop {r4, pc}"); }
ENTRY(HardFault_Handler, 3) ENTRY(MemManage_Handler, 4)

/* SVC #0 gives privilege back to the thread code */
void SVC_Handler(void) { __set_CONTROL(__get_CONTROL() & ~1u); }

__attribute__((noinline)) static uint32_t rd(uint32_t a) { return *(volatile uint32_t *)a; }
__attribute__((noinline)) static void wr(uint32_t a, uint32_t v) { *(volatile uint32_t *)a = v; }
static void clr(void) { f_n = 0; f_kind = 0; f_cfsr = 0; f_mmfar = 0; }
static void region(uint32_t n, uint32_t base, uint32_t rasr) { MPU_RNR = n; MPU_RBAR = base; MPU_RASR = rasr; }

/* a function that will be copied into the local RAM (region 1 is execute-never) */
__attribute__((noinline)) uint32_t ram_fn_src(void) { return 0x1234; }
static uint16_t ram_code[8] __attribute__((aligned(4)));

int main(void) {
  /* reset state and registers */
  R(0, MPU_TYPE);                                  /* DREGION = 8 */
  R(1, MPU_CTRL);
  R(2, rd(0x20080000) == rd(0x20080000));          /* with the MPU off everything is reachable */
  region(7, 0x2007C000, 0); R(3, MPU_RNR); MPU_RBAR = 0x20080000u | 0x10u | 5u; R(4, MPU_RNR); R(5, MPU_RBAR);   /* VALID + REGION picks region 5 */
  MPU_RASR = 0;

  /* the map: 0 flash read-only (AP 6), 1 local RAM read/write but execute-never, 2 APB peripherals, 3 AHB RAM bank 0 privileged only,
     4 AHB RAM bank 1 no access, 5 GPIO, 6 System Control Space; 7: bank 0 again, no access, with its first 2 KB subregion disabled */
  region(0, 0x00000000, AP(6) | SIZE(18) | 1);     /* 512 KB */
  region(1, 0x10000000, AP(3) | XN | SIZE(14) | 1);   /* 32 KB */
  region(2, 0x40000000, AP(3) | XN | SIZE(19) | 1);   /* 1 MB */
  region(3, 0x2007C000, AP(1) | XN | SIZE(13) | 1);   /* 16 KB */
  region(4, 0x20080000, AP(0) | XN | SIZE(13) | 1);
  region(5, 0x2009C000, AP(3) | XN | SIZE(13) | 1);
  region(6, 0xE0000000, AP(3) | XN | SIZE(19) | 1);
  region(7, 0x2007C000, AP(0) | XN | SRD(0x01) | SIZE(13) | 1);
  MPU_RNR = 2; R(6, MPU_RBAR); R(7, MPU_RASR);
  SCB->SHCSR |= SCB_SHCSR_MEMFAULTENA;
  MPU_CTRL = 1; __asm volatile("dsb\n isb");

  /* a read from region 4 (no access) */
  clr(); (void)rd(0x20080004); R(8, f_n); R(9, f_kind); R(10, f_cfsr); R(11, f_mmfar);
  /* a write to region 0 (read-only flash) */
  clr(); wr(0x00001000, 5); R(12, f_n); R(13, f_cfsr); R(14, f_mmfar);
  /* reads from the flash and the local RAM are allowed */
  clr(); (void)rd(0x00000100); (void)rd(0x10000100); R(15, f_n);
  /* region 7 overlaps region 3: the higher number wins, but its disabled first subregion leaves 0x2007C000-0x2007C7FF to region 3 */
  clr(); wr(0x2007C010, 0xAB); R(16, f_n); R(17, rd(0x2007C010));
  clr(); (void)rd(0x2007C800); R(18, f_n); R(19, f_mmfar);
  /* no region covers the AHB peripherals at 0x50000000: without PRIVDEFENA that is a fault, with it privileged code uses the default map */
  clr(); (void)rd(0x50004000); R(20, f_n); R(21, f_mmfar);
  MPU_CTRL = 1 | 4; __asm volatile("dsb\n isb");
  clr(); (void)rd(0x50004000); R(22, f_n);
  /* unprivileged: region 3 (privileged only) faults, region 5 does not; an SVC gives privilege back */
  clr(); __set_CONTROL(1); (void)rd(0x2007C010); R(23, f_n); R(24, f_cfsr); (void)rd(0x2009C000); R(25, f_n);
  __asm volatile("svc #0"); R(26, __get_CONTROL() & 1);
  /* code in execute-never RAM: an instruction fetch fault (IACCVIOL), no MMFAR */
  { const uint16_t *s = (const uint16_t *)((uint32_t)ram_fn_src & ~1u); for (int i = 0; i < 8; i++) ram_code[i] = s[i];
    clr(); uint32_t (*f)(void) = (uint32_t (*)(void))((uint32_t)ram_code | 1u); uint32_t v = f(); R(27, f_n); R(28, f_cfsr); R(29, v == 0x1234); }
  /* MemManage not enabled: the same read escalates to HardFault (HFSR.FORCED) */
  SCB->SHCSR &= ~SCB_SHCSR_MEMFAULTENA;
  clr(); (void)rd(0x20080004); R(30, f_kind); R(31, f_hfsr); R(32, f_cfsr);
  SCB->SHCSR |= SCB_SHCSR_MEMFAULTENA;
  /* the alias registers reach region RNR too */
  MPU_RNR = 4; R(33, MPU_RASR_A1 == MPU_RASR); R(34, MPU_RBAR_A1);
  /* MPU off again: region 4 is reachable */
  MPU_CTRL = 0; __asm volatile("dsb\n isb");
  clr(); (void)rd(0x20080004); R(35, f_n);
  R(63, 0xC0DE);
  for (;;) { }
}
