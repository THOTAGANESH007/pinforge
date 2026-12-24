#include <stdint.h>
#include "stm32f4xx.h"

/* NUCLEO-F411RE: the Cortex-M4F's floating-point unit (FPU). The same sum of sin(x) squared is computed twice:
   with float, which the FPU does in hardware (VMUL, VADD, VDIV: one instruction each), and with double, which this FPU
   cannot do (single precision only), so the compiler calls library routines for every operation.
   SysTick counts CPU cycles (16 MHz, no interrupt) to time both. The startup code switched the FPU on (CPACR);
   without that, the first float instruction is a UsageFault. */
#define N 200

__attribute__((noinline)) static float sum_f(void) {
    float acc = 0.0f;
    for (int i = 0; i < N; i++) {
        float x = (float)i * 0.01f;                      /* 0 .. 2 */
        float x2 = x * x;
        float s = x * (1.0f - x2 / 6.0f * (1.0f - x2 / 20.0f * (1.0f - x2 / 42.0f)));   /* sin(x), 4 terms */
        acc += s * s;
    }
    return acc;
}
__attribute__((noinline)) static double sum_d(void) {
    double acc = 0.0;
    for (int i = 0; i < N; i++) {
        double x = (double)i * 0.01;
        double x2 = x * x;
        double s = x * (1.0 - x2 / 6.0 * (1.0 - x2 / 20.0 * (1.0 - x2 / 42.0)));
        acc += s * s;
    }
    return acc;
}

static void putc_(char c) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static void put6(double v) {                            /* v with 6 decimals (integer arithmetic) */
    uint32_t w = (uint32_t)v, f = (uint32_t)((v - (double)w) * 1000000.0 + 0.5);
    if (f >= 1000000) { w++; f -= 1000000; }
    putu(w); putc_('.');
    for (uint32_t d = 100000; d; d /= 10) { putc_('0' + f / d); f %= d; }
}
static uint32_t cycles(void (*run)(void)) {             /* SysTick counts down at the CPU clock */
    SysTick->VAL = 0;
    uint32_t a = SysTick->VAL;
    run();
    uint32_t b = SysTick->VAL;
    return (a - b) & 0xFFFFFF;
}
static volatile float rf;
static volatile double rd;
static void run_f(void) { rf = sum_f(); }
static void run_d(void) { rd = sum_d(); }

int main(void) {
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN;
    gpio_mode(GPIOA, 5, GPIO_OUT);
    gpio_af(GPIOA, 2, 7);
    USART2->BRR = 139;
    USART2->CR1 = USART_CR1_UE | USART_CR1_TE;
    SysTick->LOAD = 0xFFFFFF;
    SysTick->CTRL = 5;                                  /* processor clock, no interrupt */

    puts_("FPU: sum of sin(x)^2 for 200 points\r\n");
    for (uint32_t round = 1;; round++) {
        uint32_t cf = cycles(run_f), cd = cycles(run_d);
        puts_("float  (FPU hardware): "); put6(rf); puts_("  in "); putu(cf); puts_(" cycles\r\n");
        puts_("double (software)    : "); put6(rd); puts_("  in "); putu(cd); puts_(" cycles\r\n");
        puts_("float is "); putu((cd + cf / 2) / cf); puts_("x faster\r\n");
        GPIOA->ODR ^= 1u << 5;
        for (volatile uint32_t i = 0; i < 800000; i++);   /* about a second */
        if (round == 3) puts_("(the cycle counts stay the same every round)\r\n");
    }
}
