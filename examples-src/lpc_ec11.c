#include <stdint.h>
#include "lpc17xx.h"

/* EC11 rotary encoder on the LPC1768: S1 on P2.13, S2 on P2.12, the push switch KEY on P2.11.
   GPIO interrupts on both edges of S1 and S2 feed a state table that turns every valid step of the quadrature cycle into
   +1 or -1 and ignores impossible jumps. Contact bounce on one output only steps back and forth, so it cancels out.
   One click of a 20-detent EC11 is a full cycle: 4 steps. (The LPC1768's quadrature encoder interface, QEI, is not
   simulated yet, so this uses GPIO interrupts.)
   Press the knob (KEY) to set the position back to 0. KEY switches to GND with no pull-up on the module: P2.11 uses the
   chip's pull-up (the default). Wiring: the module's 5V pin and GND to 3V3 and GND. Turn the knob with the buttons in its
   inspector. Serial console on UART0 at 9600 baud. CCLK = 4 MHz (internal RC). */
static volatile int32_t steps;
static uint32_t last;   /* (S1 << 1) | S2 at the previous interrupt */
static const int8_t table[16] = { 0, -1, 1, 0,  1, 0, 0, -1,  -1, 0, 0, 1,  0, 1, -1, 0 };

static uint32_t ab(void) { uint32_t p = LPC_GPIO2->FIOPIN; return (((p >> 13) & 1u) << 1) | ((p >> 12) & 1u); }   /* (S1 << 1) | S2 */

void EINT3_IRQHandler(void) {   /* GPIO interrupts share the EINT3 vector */
    LPC_GPIOINT->IO2IntClr = (1u << 12) | (1u << 13);
    uint32_t now = ab();
    steps += table[(last << 2) | now];   /* clockwise (S1 falls first) counts up */
    last = now;
}

static void putc_(char c) { while (!(LPC_UART0->LSR & 0x20)) { } LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void num(int32_t v) { char b[12]; int i = 0; uint32_t u = v < 0 ? -v : v; do { b[i++] = (char)('0' + u % 10); u /= 10; } while (u); if (v < 0) putc_('-'); while (i) putc_(b[--i]); }

int main(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                     /* P0.2 = TXD0, P0.3 = RXD0 */
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_PINCON->PINMODE4 = (LPC_PINCON->PINMODE4 & ~(0xFu << 24)) | (0xAu << 24);   /* P2.12, P2.13: no pull (pulled up on the module); P2.11 keeps its pull-up */
    last = ab();
    LPC_GPIOINT->IO2IntEnR |= (1u << 12) | (1u << 13);
    LPC_GPIOINT->IO2IntEnF |= (1u << 12) | (1u << 13);
    NVIC_EnableIRQ(EINT3_IRQn);

    puts_("EC11 on P2.13 / P2.12 (GPIO interrupts), KEY on P2.11\r\n");
    int32_t shown = 0; uint32_t keyMs = 0, keyWas = 1;
    for (;;) {
        int32_t pos = steps / 4;   /* 4 steps per click */
        if (pos != shown) { shown = pos; puts_("position: "); num(pos); puts_("\r\n"); }
        uint32_t key = (LPC_GPIO2->FIOPIN >> 11) & 1u;   /* 0 = pressed */
        if (key != keyWas) { keyMs = 0; keyWas = key; }
        else if (keyMs < 4000 && ++keyMs == 4000 && !key) {   /* the same level for a while: not bounce */
            __disable_irq(); steps = 0; __enable_irq(); shown = 0; puts_("KEY: position set to 0\r\n");
        }
    }
}
