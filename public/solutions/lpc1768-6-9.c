#include <stdint.h>
#include "lpc17xx.h"

/* Module test 6: HC-SR04 distance meter. TRIG on P1.27, ECHO on P1.26 = CAP0.0. Timer0 counts microseconds
   (PCLK 1 MHz); its capture unit stores TC in CR0 at both edges of ECHO. A measurement every 100 ms; the distance
   in whole cm (58 us per cm) on UART0, or "out of range" above 400 cm. CCLK = 4 MHz. */
#define TRIG (1u << 27)

static volatile uint32_t t_rise, width, done;
void TIMER0_IRQHandler(void) {
    LPC_TIM0->IR = 1u << 4;                     /* clear the CR0 flag */
    if (LPC_TIM0->CCR & 1u) {                   /* the rising edge: the echo starts */
        t_rise = LPC_TIM0->CR0;
        LPC_TIM0->CCR = (1u << 1) | (1u << 2);  /* next: the falling edge, with interrupt */
    } else {                                    /* the falling edge: the echo is over */
        width = LPC_TIM0->CR0 - t_rise;
        LPC_TIM0->CCR = 0;
        done = 1;
    }
}

static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

int main(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_PINCON->PINSEL3 |= 3u << 20;            /* P1.26 = CAP0.0 */
    LPC_GPIO1->FIOCLR = TRIG; LPC_GPIO1->FIODIR |= TRIG;
    LPC_TIM0->PR = 0; LPC_TIM0->TCR = 2; LPC_TIM0->TCR = 1;   /* 1 count per microsecond */
    NVIC_EnableIRQ(TIMER0_IRQn);
    puts_("distance meter\r\n");

    uint32_t next = LPC_TIM0->TC;
    for (;;) {
        while (LPC_TIM0->TC - next > 0x80000000u) { }   /* wait for the next 100 ms mark */
        next += 100000;
        done = 0;
        LPC_TIM0->IR = 1u << 4;
        LPC_TIM0->CCR = (1u << 0) | (1u << 2);  /* capture the rising edge, with interrupt */
        LPC_GPIO1->FIOSET = TRIG;
        uint32_t t = LPC_TIM0->TC; while (LPC_TIM0->TC - t < 12) { }   /* 12 us */
        LPC_GPIO1->FIOCLR = TRIG;
        t = LPC_TIM0->TC;
        while (!done && LPC_TIM0->TC - t < 60000) { }  /* the longest echo is about 38 ms */
        LPC_TIM0->CCR = 0;
        if (!done) puts_("no echo\r\n");
        else if (width > 400 * 58) puts_("out of range\r\n");
        else { puts_("distance "); put_uint((width + 29) / 58); puts_(" cm\r\n"); }
    }
}
