#include <stdint.h>
#include "lpc17xx.h"

/* Watchdog: the program feeds the watchdog while it runs normally (LED on P2.0 blinks). Press the button on P2.1 to make the program hang in an endless
   loop: nobody feeds the watchdog any more, and after 1 s it resets the chip. After every start the program prints why the chip started (RSID) and a
   boot count kept in the RTC's battery-backed register GPREG0 (RAM variables start again from 0, GPREG0 survives a reset; after the RTC
   domain lost power, RTC_AUX.RTC_OSCF = 1 and GPREG0 holds an arbitrary value, so the count starts again from 0).
   Watchdog clock: internal RC 4 MHz, divided by 4 = 1 count per microsecond, so WDTC = 1000000 gives a 1 s time-out. CCLK = 4 MHz, UART0 9615 baud. */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static void wait_tx(void) { while (!(LPC_UART0->LSR & LSR_TEMT)); }   /* let the last characters leave before a reset cuts them off */

static void wdt_feed(void) {                     /* 0xAA then 0x55 with nothing in between: an interrupt here would be a feed error */
    __asm volatile ("cpsid i");
    LPC_WDT->WDFEED = 0xAA; LPC_WDT->WDFEED = 0x55;
    __asm volatile ("cpsie i");
}
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

int main(void) {
    uart0_init();
    uint32_t why = LPC_SC->RSID;
    LPC_SC->RSID = why;                          /* write 1s to clear the bits we have read */
    if (LPC_RTC->RTC_AUX & 0x10) {               /* RTC_OSCF = 1: the RTC domain lost power, so GPREG0 holds an arbitrary value: start counting from 0 */
        LPC_RTC->GPREG0 = 0; LPC_RTC->RTC_AUX = 0x10;
    }
    uint32_t boots = LPC_RTC->GPREG0 + 1; LPC_RTC->GPREG0 = boots;
    puts_("\r\nstart number "); putu(boots); puts_(", reset cause: ");
    if (why & 4) puts_("WATCHDOG (the program stopped feeding it)");
    else if (why & 2) puts_("reset button");
    else if (why & 1) puts_("power-on");
    else puts_("unknown");
    puts_("\r\n");

    LPC_GPIO2->FIODIR |= 1u << 0;                /* LED on P2.0 */
    SysTick->LOAD = 4000 - 1; SysTick->CTRL = 7; /* 1 ms tick */

    LPC_WDT->WDCLKSEL = 0;                       /* internal RC */
    LPC_WDT->WDTC = 1000000;                     /* 1 s */
    LPC_WDT->WDMOD = 3;                          /* WDEN + WDRESET: a time-out resets the chip (both bits stay set until then) */
    wdt_feed();                                  /* the first feed starts it */
    puts_("watchdog running (1 s). Press the button to make the program hang.\r\n");

    uint32_t next = 0;
    for (;;) {
        if (ms >= next) {
            next += 250;
            LPC_GPIO2->FIOPIN ^= 1u << 0;        /* heartbeat */
            wdt_feed();                          /* everything is fine: feed every 250 ms */
        }
        if (!((LPC_GPIO2->FIOPIN >> 1) & 1)) {   /* button on P2.1 (pulled up, pressed = 0) */
            puts_("button pressed: the program hangs now; the watchdog will reset the chip in 1 s...\r\n");
            wait_tx();
            for (;;) { }                         /* a bug that never returns: no more feeding */
        }
    }
}
