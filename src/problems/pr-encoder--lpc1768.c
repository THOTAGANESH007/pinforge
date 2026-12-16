#include <stdint.h>
#include "lpc17xx.h"

/* An EC11 rotary encoder module (20 clicks a turn, one full A/B cycle per click, 10 k pull-ups on the module): A on P2.11, B on P2.12.
   Clockwise, A falls first; at rest both are high. The contacts bounce. UART0 (P0.2) at 9600 baud. CCLK = 4 MHz. */
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static volatile int32_t vol = 50;               /* 0 to 100 */

/* quadrature decoder: the change from the last A/B state to this one is +1 (a quarter step clockwise), -1, or 0 (no change,
   or a jump of two that cannot be read). A bounce goes one way and straight back, so it adds +1 and -1: nothing. */
static const int8_t QD[16] = { 0, -1, 1, 0,  1, 0, 0, -1,  -1, 0, 0, 1,  0, 1, -1, 0 };
static volatile uint8_t prev = 3;
static volatile int8_t acc;
void EINT3_IRQHandler(void) {                   /* the GPIO interrupts of ports 0 and 2 share this one */
    LPC_GPIOINT->IO2IntClr = (1u << 11) | (1u << 12);
    uint32_t p = LPC_GPIO2->FIOPIN;
    uint8_t s = (uint8_t)((((p >> 11) & 1u) << 1) | ((p >> 12) & 1u));   /* A B */
    acc += QD[(prev << 2) | s];
    prev = s;
    if (s == 3) {                                /* back at rest (a click): which way did it go? */
        if (acc >= 2 && vol < 100) vol++;
        else if (acc <= -2 && vol > 0) vol--;
        acc = 0;
    }
}

int main(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* TXD0, RXD0 */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    /* P2.11 and P2.12 are GPIO inputs after reset */
    LPC_GPIOINT->IO2IntEnR |= (1u << 11) | (1u << 12);   /* both edges of A and B */
    LPC_GPIOINT->IO2IntEnF |= (1u << 11) | (1u << 12);
    NVIC_EnableIRQ(EINT3_IRQn);
    int32_t shown = -1;
    for (;;) {
        int32_t v = vol;
        if (v != shown) { shown = v; puts_("volume "); put_uint(v); puts_("\r\n"); }
    }
}
