#include <stdint.h>
#include "lpc17xx.h"

/* Final test: a watchdog-protected tank level controller. Level sensor: the potentiometer on P1.31 (AD0.5),
   0 to 100 %. Pump: relay on P0.4 (HIGH = on). Alarm LED on P1.18. Status on UART0 every 0.5 s. Typing "hang"
   makes the program hang (a test of the watchdog). CCLK = 4 MHz, PCLK = 1 MHz. */
#define PUMP  (1u << 4)
#define ALARM (1u << 18)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int k = 0; do { b[k++] = '0' + v % 10; v /= 10; } while (v); while (k) putc_(b[--k]); }
static uint32_t adc_level(void) {               /* AD0.5: 0 to 4095 */
    LPC_ADC->ADCR = (1u << 5) | ADCR_PDN | (1u << 24);
    uint32_t d; while (!((d = LPC_ADC->ADDR5) & (1u << 31))) { }
    return (d >> 4) & 0xFFF;
}
static void wdt_feed(void) { __disable_irq(); LPC_WDT->WDFEED = 0xAA; LPC_WDT->WDFEED = 0x55; __enable_irq(); }

int main(void) {
    LPC_GPIO0->FIOCLR = PUMP; LPC_GPIO0->FIODIR |= PUMP;     /* the pump is off before the pin drives */
    LPC_GPIO1->FIOCLR = ALARM; LPC_GPIO1->FIODIR |= ALARM;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_SC->PCONP |= PCONP_PCADC;
    LPC_PINCON->PINSEL3 |= 3u << 30;                                          /* P1.31 = AD0.5 */
    LPC_PINCON->PINMODE3 = (LPC_PINCON->PINMODE3 & ~(3u << 30)) | (2u << 30); /* no pull resistor */
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    uint32_t cause = LPC_SC->RSID; LPC_SC->RSID = cause;
    puts_(cause & 4 ? "restarted by the watchdog\r\n" : "level controller\r\n");
    LPC_WDT->WDCLKSEL = (1u << 31) | 0; LPC_WDT->WDTC = 499999; LPC_WDT->WDMOD = 3;   /* 0.5 s, reset */
    wdt_feed();

    uint32_t next = 0, pump = 0, match = 0;
    for (;;) {
        uint32_t c = adc_level(), level = c * 100 / 4095;
        int fault = c < 40 || c > 4055;         /* a broken wire reads 0 or 4095 */
        int high = !fault && level > 90;
        if (fault || high) pump = 0;
        else if (level < 40) pump = 1;          /* the band: on below 40 %, off above 60 % */
        else if (level > 60) pump = 0;
        if (pump) LPC_GPIO0->FIOSET = PUMP; else LPC_GPIO0->FIOCLR = PUMP;
        if (fault || high) LPC_GPIO1->FIOSET = ALARM; else LPC_GPIO1->FIOCLR = ALARM;
        if (ms >= next) {
            next = ms + 500;
            puts_("level "); if (fault) puts_("--"); else { put_uint(level); puts_(" %"); }
            puts_(", pump "); puts_(pump ? "ON" : "off");
            if (fault) puts_(", SENSOR FAULT"); else if (high) puts_(", HIGH LEVEL");
            puts_("\r\n");
        }
        if (LPC_UART0->LSR & LSR_RDR) {         /* "hang" makes the program hang: a test of the watchdog */
            char ch = LPC_UART0->RBR;
            match = ch == "hang"[match] ? match + 1 : ch == 'h';
            if (match == 4) { puts_("hanging\r\n"); for (;;) { } }
        }
        wdt_feed();
    }
}
