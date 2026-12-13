#include <stdint.h>
#include "lpc17xx.h"

/* Interrupts: Timer0 match toggles the LED on P2.0 every 500 ms; a falling edge on P2.1 raises a GPIO interrupt (EINT3 vector);
   the main loop reports both over UART0. CCLK = 4 MHz, Timer0 runs from PCLK = 1 MHz.
   A real button bounces: its contact opens and closes a few times for some milliseconds, so one press gives several falling edges (and so does a
   release). The interrupt therefore only starts a check: it turns itself off, and 20 ms later SysTick looks whether the button is still down;
   it is switched on again once the button has been released for 20 ms. One press = one count. */
static volatile uint32_t ticks, presses, ms, check_at, released_ms;
static volatile int led, wait_release;

void TIMER0_IRQHandler(void) {
    LPC_TIM0->IR = 1;                                   /* clear the MR0 flag */
    ticks++; led = !led;
    if (led) LPC_GPIO2->FIOSET = 1u << 0; else LPC_GPIO2->FIOCLR = 1u << 0;
}
void EINT3_IRQHandler(void) {
    if (LPC_GPIOINT->IO2IntStatF & (1u << 1)) {
        LPC_GPIOINT->IO2IntClr = 1u << 1;
        LPC_GPIOINT->IO2IntEnF &= ~(1u << 1);           /* ignore the bounce that follows */
        check_at = ms + 20;                             /* look again in 20 ms */
    }
}
void SysTick_Handler(void) {                            /* every 1 ms */
    ms++;
    int down = !((LPC_GPIO2->FIOPIN >> 1) & 1);         /* P2.1 to GND, pulled up: 0 = pressed */
    if (check_at && ms == check_at) {
        check_at = 0;
        if (down) { presses++; wait_release = 1; released_ms = 0; }
        else { LPC_GPIOINT->IO2IntClr = 1u << 1; LPC_GPIOINT->IO2IntEnF |= 1u << 1; }   /* only a glitch: listen again */
    }
    if (wait_release) {
        if (down) released_ms = 0;
        else if (++released_ms >= 20) { wait_release = 0; LPC_GPIOINT->IO2IntClr = 1u << 1; LPC_GPIOINT->IO2IntEnF |= 1u << 1; }
    }
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

int main(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_GPIO2->FIODIR |= 1u << 0;
    LPC_TIM0->PR = 999;                                 /* 1 MHz / 1000 = 1 kHz timer tick */
    LPC_TIM0->MR0 = 499;                                /* 500 ticks */
    LPC_TIM0->MCR = 3;                                  /* interrupt and reset on MR0 */
    LPC_TIM0->TCR = 1;
    NVIC_EnableIRQ(TIMER0_IRQn);
    LPC_GPIOINT->IO2IntEnF = 1u << 1;                   /* falling edge on P2.1 */
    NVIC_EnableIRQ(EINT3_IRQn);
    SysTick->LOAD = 4000 - 1; SysTick->CTRL = 7;        /* 1 ms tick for the debounce check */
    puts_("Timer0 + GPIO interrupts\r\n");
    uint32_t seenT = 0, seenP = 0;
    for (;;) {
        if (ticks != seenT) { seenT = ticks; puts_("Timer0 tick "); putu(seenT); puts_("\r\n"); }
        if (presses != seenP) { seenP = presses; puts_("button interrupt, count = "); putu(seenP); puts_("\r\n"); }
    }
}
