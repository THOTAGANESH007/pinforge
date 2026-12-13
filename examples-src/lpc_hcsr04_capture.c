#include <stdint.h>
#include "lpc17xx.h"

/* HC-SR04 with Timer0 capture: TRIG on P1.27, ECHO on P1.26 (CAP0.0), results on UART0 (9615 baud). The sensor needs 5 V, so the circuit has
   a 5 V supply part (its GND is tied to the board GND). ECHO is a 5 V signal; LPC1768 pins are 5 V tolerant.
   Timer0 counts microseconds (PCLK = CCLK / 4 = 1 MHz, prescaler 0). Instead of watching the pin in a loop, the capture unit copies TC into CR0
   at the moment ECHO rises and again when it falls; the interrupt handler only stores the two values. ECHO is high for 58.3 us per cm. */
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

static volatile uint32_t t_rise, width;
static volatile int done;

void TIMER0_IRQHandler(void) {
    LPC_TIM0->IR = 1u << 4;                          /* clear the CR0 capture flag */
    if (LPC_TIM0->CCR & 1u) {                        /* this was the rising edge */
        t_rise = LPC_TIM0->CR0;
        LPC_TIM0->CCR = (1u << 1) | (1u << 2);       /* next: capture the falling edge, with interrupt */
    } else {                                         /* the falling edge: the echo is over */
        width = LPC_TIM0->CR0 - t_rise;
        LPC_TIM0->CCR = 0;
        done = 1;
    }
}

static uint32_t us_now(void) { return LPC_TIM0->TC; }
static void wait_us(uint32_t n) { uint32_t t = us_now(); while (us_now() - t < n); }
static void wait_ms(uint32_t n) { while (n--) wait_us(1000); }

int main(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_PINCON->PINSEL3 |= 3u << 20;                 /* P1.26 = CAP0.0 (ECHO) */
    LPC_GPIO1->FIODIR |= 1u << 27;                   /* P1.27 = TRIG output */
    LPC_TIM0->PR = 0; LPC_TIM0->TCR = 1;
    NVIC_EnableIRQ(TIMER0_IRQn);
    puts_("HC-SR04 with Timer0 capture: TRIG = P1.27, ECHO = P1.26 (CAP0.0)\r\n");
    for (;;) {
        done = 0;
        LPC_TIM0->IR = 1u << 4;
        LPC_TIM0->CCR = (1u << 0) | (1u << 2);       /* capture the rising edge, with interrupt */
        LPC_GPIO1->FIOSET = 1u << 27; wait_us(12); LPC_GPIO1->FIOCLR = 1u << 27;
        uint32_t t = us_now();
        while (!done && us_now() - t < 50000);       /* the longest echo is about 38 ms */
        uint32_t ccr = LPC_TIM0->CCR;
        LPC_TIM0->CCR = 0;
        if (done) {
            uint32_t mm = width * 343u / 2000u;
            if (mm > 4000) puts_("out of range (nothing within 4 m)\r\n");
            else { puts_("distance = "); putu(mm / 10); putc_('.'); putu(mm % 10); puts_(" cm   (echo "); putu(width); puts_(" us)\r\n"); }
            wait_ms(300);
        } else if (ccr & 1u) { puts_("no echo: is the sensor wired and powered with 5 V?\r\n"); wait_ms(500); }
        else { puts_("echo never ended\r\n"); wait_ms(300); }
    }
}
