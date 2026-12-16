#include <stdint.h>
#include "stm32f1.h"

/* An EC11 rotary encoder module (20 clicks a turn, one full A/B cycle per click, 10 k pull-ups on the module): A on PA0, B on PA1.
   Clockwise, A falls first; at rest both are high. The contacts bounce. USART1 (PA9) at 115200 baud. 8 MHz HSI. */
static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static volatile int32_t vol = 50;               /* 0 to 100 */

/* quadrature decoder: the change from the last A/B state to this one is +1 (a quarter step clockwise), -1, or 0 (no change,
   or a jump of two that cannot be read). A bounce goes one way and straight back, so it adds +1 and -1: nothing. */
static const int8_t QD[16] = { 0, -1, 1, 0,  1, 0, 0, -1,  -1, 0, 0, 1,  0, 1, -1, 0 };
static volatile uint8_t prev = 3;
static volatile int8_t acc;
static void decode(void) {
    uint8_t s = (uint8_t)(((GPIOA->IDR & 1u) << 1) | ((GPIOA->IDR >> 1) & 1u));   /* A B */
    acc += QD[(prev << 2) | s];
    prev = s;
    if (s == 3) {                                /* back at rest (a click): which way did it go? */
        if (acc >= 2 && vol < 100) vol++;
        else if (acc <= -2 && vol > 0) vol--;
        acc = 0;
    }
}
void EXTI0_IRQHandler(void) { EXTI->PR = 1u << 0; decode(); }
void EXTI1_IRQHandler(void) { EXTI->PR = 1u << 1; decode(); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    /* PA0, PA1: floating inputs after reset (the module has the pull-ups); EXTI lines 0 and 1 are port A after reset */
    EXTI->RTSR |= 3u; EXTI->FTSR |= 3u; EXTI->IMR |= 3u;   /* both edges of A and B */
    NVIC_EnableIRQ(EXTI0_IRQn); NVIC_EnableIRQ(EXTI1_IRQn);
    int32_t shown = -1;
    for (;;) {
        int32_t v = vol;
        if (v != shown) { shown = v; puts_("volume "); put_uint(v); puts_("\r\n"); }
    }
}
