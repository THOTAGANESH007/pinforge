#include <stdint.h>
#include "lpc17xx.h"

/* Real-time clock: the RTC counts seconds, minutes, hours, days, months and years by itself from its 32.768 kHz crystal. This program sets the date and
   time once, then the RTC interrupt runs every second (CIIR) to print the time and toggle the LED on P2.0. An alarm (ALHOUR / ALMIN / ALSEC with AMR)
   fires at midnight: the clock starts 10 s before the new year. UART0 at 9615 baud, CCLK = 4 MHz.
   The RTC sits in the battery domain: on a real board with a coin cell it keeps the time while the board is off, so the program only sets the time
   when RTC_AUX says the oscillator was stopped (time not valid). In the simulator every Run is a power-on, so it sets it every time. */
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put2(uint32_t v) { putc_('0' + v / 10 % 10); putc_('0' + v % 10); }
static void put4(uint32_t v) { put2(v / 100); put2(v % 100); }

static const char *const DAY[7] = { "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat" };
static volatile int tick, alarm;

void RTC_IRQHandler(void) {
    uint32_t ilr = LPC_RTC->ILR;
    if (ilr & 1) tick = 1;                      /* a counter selected in CIIR was incremented (here: every second) */
    if (ilr & 2) alarm = 1;                     /* the alarm matched */
    LPC_RTC->ILR = ilr;                         /* write 1 to clear the flags we handled */
}

int main(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_GPIO2->FIODIR |= 1u << 0;

    if (LPC_RTC->RTC_AUX & 0x10) {              /* RTC_OSCF: the RTC lost power, the time is not valid: set it */
        LPC_RTC->CCR = 2;                       /* stop, hold the divider in reset while setting */
        LPC_RTC->YEAR = 2026; LPC_RTC->MONTH = 12; LPC_RTC->DOM = 31; LPC_RTC->DOW = 4; LPC_RTC->DOY = 365;
        LPC_RTC->HOUR = 23; LPC_RTC->MIN = 59; LPC_RTC->SEC = 50;
        LPC_RTC->CALIBRATION = 0;
        LPC_RTC->RTC_AUX = 0x10;                /* clear RTC_OSCF: the time is valid now */
        puts_("RTC time set\r\n");
    } else puts_("RTC was already running: keeping its time\r\n");
    LPC_RTC->ALHOUR = 0; LPC_RTC->ALMIN = 0; LPC_RTC->ALSEC = 0;
    LPC_RTC->AMR = 0xF8;                        /* compare SEC, MIN and HOUR only: every day at 00:00:00 */
    LPC_RTC->CIIR = 1;                          /* interrupt on every second */
    LPC_RTC->ILR = 3;
    NVIC_EnableIRQ(RTC_IRQn);
    LPC_RTC->CCR = 1;                           /* run */

    for (;;) {
        if (tick) {
            tick = 0;
            uint32_t t0 = LPC_RTC->CTIME0, t1 = LPC_RTC->CTIME1;   /* one read each: all fields from the same second */
            puts_(DAY[(t0 >> 24) & 7]); putc_(' ');
            put4((t1 >> 16) & 0xFFF); putc_('-'); put2((t1 >> 8) & 0xF); putc_('-'); put2(t1 & 0x1F); putc_(' ');
            put2((t0 >> 16) & 0x1F); putc_(':'); put2((t0 >> 8) & 0x3F); putc_(':'); put2(t0 & 0x3F); puts_("\r\n");
            LPC_GPIO2->FIOPIN ^= 1u << 0;
        }
        if (alarm) { alarm = 0; puts_("*** ALARM: midnight. Happy new year! ***\r\n"); }
    }
}
