#include <stdint.h>
#include "lpc17xx.h"

/* Module test 13: a controller that recovers from a hang. Heartbeat LED on P1.18 (every 250 ms), COUNT button on
   P2.11, FAULT button on P2.12 (makes the program hang), both to GND. UART0 at 9600 baud. CCLK = 4 MHz. */
#define LED   (1u << 18)
#define COUNT (1u << 11)
#define FAULT (1u << 12)

static volatile uint32_t ms, presses;
static uint32_t level = 1, n = 10;              /* the COUNT button, debounced: 10 ms of the same level */
void SysTick_Handler(void) {
    ms++;
    if (LPC_GPIO2->FIOPIN & COUNT) { if (n < 10) n++; } else if (n > 0) n--;
    if (n == 0 && level) { level = 0; presses++; } else if (n == 10) level = 1;
}

static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int k = 0; do { b[k++] = '0' + v % 10; v /= 10; } while (v); while (k) putc_(b[--k]); }
static void wdt_feed(void) { __disable_irq(); LPC_WDT->WDFEED = 0xAA; LPC_WDT->WDFEED = 0x55; __enable_irq(); }

int main(void) {
    uart0_init();
    LPC_GPIO1->FIODIR |= LED;
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    if (LPC_RTC->RTC_AUX & 0x10) { LPC_RTC->GPREG0 = 0; LPC_RTC->GPREG1 = 0; LPC_RTC->RTC_AUX = 0x10; }   /* RTC power-on */
    uint32_t cause = LPC_SC->RSID;
    LPC_SC->RSID = cause;
    if (cause & 4) {
        LPC_RTC->GPREG1 = LPC_RTC->GPREG1 + 1;
        puts_("recovered from a hang (watchdog), resets: "); put_uint(LPC_RTC->GPREG1); puts_("\r\n");
    } else puts_("power-on\r\n");
    puts_("count "); put_uint(LPC_RTC->GPREG0); puts_("\r\n");

    LPC_WDT->WDCLKSEL = (1u << 31) | 0;         /* internal RC, locked */
    LPC_WDT->WDTC = 499999;                     /* (499999 + 1) x 4 / 4 MHz = 0.5 s */
    LPC_WDT->WDMOD = 3;                         /* reset on time-out */
    wdt_feed();

    uint32_t seen = 0, next = 250;
    for (;;) {
        if (ms >= next) { next += 250; LPC_GPIO1->FIOPIN ^= LED; }
        if (presses != seen) {
            seen = presses;
            LPC_RTC->GPREG0 = LPC_RTC->GPREG0 + 1;  /* the count lives in the battery domain */
            puts_("count "); put_uint(LPC_RTC->GPREG0); puts_("\r\n");
        }
        if (!(LPC_GPIO2->FIOPIN & FAULT)) { puts_("fault: hanging\r\n"); for (;;) { } }   /* the bug */
        wdt_feed();                             /* only here: the main loop went round */
    }
}
