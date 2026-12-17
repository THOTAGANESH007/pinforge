/* A program that faults, for the debugger's fault stop and Core window (tests/e2e_debug_hw.js): a call to an address with bit 0
   clear asks for ARM state, which a Cortex-M does not have: a UsageFault (INVSTATE) that escalates to HardFault. */
#include <stdint.h>
static volatile int count;
static void helper(void) { count++; }
int main(void) {
    count = 1;
    void (*f)(void) = (void (*)(void))((uint32_t)helper & ~1u);
    f();
    for (;;) { }
}
