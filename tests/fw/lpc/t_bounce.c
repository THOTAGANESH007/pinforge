#include <stdint.h>
#include "lpc17xx.h"
/* Button bounce: P2.1 to GND with the internal pull-up (the lpc_start circuit). Counts, side by side, what a naive program and a debounced one see.
   Results at 0x2007C000: [0] falling edges seen by polling, no debounce   [1] GPIO falling-edge interrupts, no debounce
                          [2] presses after a 20 ms debounce               [3] ms since start
   CCLK = 4 MHz (internal RC), SysTick 1 ms. */
#define R ((volatile uint32_t *)0x2007C000)

void EINT3_IRQHandler(void) {
    if (LPC_GPIOINT->IO2IntStatF & (1u << 1)) { LPC_GPIOINT->IO2IntClr = 1u << 1; R[1]++; }
}
void SysTick_Handler(void) { R[3]++; }

int main(void) {
    R[0] = R[1] = R[2] = R[3] = 0;
    LPC_GPIOINT->IO2IntEnF = 1u << 1;
    NVIC_EnableIRQ(EINT3_IRQn);
    SysTick->LOAD = 4000 - 1; SysTick->CTRL = 7;
    int prev = 1, stable = 1;
    uint32_t changed = 0;
    for (;;) {
        int now = (LPC_GPIO2->FIOPIN >> 1) & 1;
        if (prev && !now) R[0]++;                       /* naive: every falling edge is a press */
        prev = now;
        if (now == stable) changed = R[3];              /* debounced: a new level must hold 20 ms */
        else if (R[3] - changed >= 20) { stable = now; if (!now) R[2]++; }
    }
}
