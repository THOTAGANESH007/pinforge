/* For the debugger's analysis windows (tests/e2e_debug_an.js): SysTick every 8000 cycles (1 ms at the Blue Pill's 8 MHz), and main()
   asleep in WFI between the interrupts. */
#include <stdint.h>
static volatile uint32_t ticks;
void SysTick_Handler(void) { ticks++; }
#define STK ((volatile uint32_t *)0xE000E010)
int main(void) {
    STK[1] = 8000 - 1;
    STK[0] = 7;
    for (;;) {
        __asm volatile ("wfi");
    }
}
