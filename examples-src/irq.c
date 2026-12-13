#include <stdint.h>
#include "stm32f1.h"

/* A real button bounces: its contact opens and closes a few times for some milliseconds, so one press gives several falling edges (and so does
   a release). The EXTI interrupt therefore only starts a check: it masks itself, and 20 ms later SysTick looks whether the button is still down;
   the line is unmasked again once the button has been released for 20 ms. One press = one count. */
static volatile uint32_t presses, ms, check_at, released_ms;
static volatile int wait_release;

void EXTI0_IRQHandler(void) {          /* button on PA0, falling edge */
    EXTI->PR = 1;                      /* clear the pending flag first */
    EXTI->IMR &= ~1u;                  /* ignore the bounce that follows */
    check_at = ms + 20;                /* look again in 20 ms */
}

void SysTick_Handler(void) {           /* every 1 ms */
    ms++;
    int down = !(GPIOA->IDR & 1u);     /* PA0 to GND, pulled up: 0 = pressed */
    if (check_at && ms == check_at) {
        check_at = 0;
        if (down) { presses++; wait_release = 1; released_ms = 0; }
        else { EXTI->PR = 1; EXTI->IMR |= 1u; }        /* only a glitch: listen again */
    }
    if (wait_release) {
        if (down) released_ms = 0;
        else if (++released_ms >= 20) { wait_release = 0; EXTI->PR = 1; EXTI->IMR |= 1u; }
    }
}

void TIM2_IRQHandler(void) {           /* timer tick, twice a second */
    TIM2->SR &= ~1u;
    GPIOC->ODR ^= 1u << 13;            /* blink the onboard LED */
}

static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_num(uint32_t v) {
    char b[11]; int i = 0;
    do { b[i++] = '0' + v % 10; v /= 10; } while (v);
    while (i) uart_putc(b[--i]);
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 5,  GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0,  GPIO_IN_PULL);  GPIOA->ODR |= 1u;     /* button, pulled up */
    gpio_cfg(GPIOA, 9,  GPIO_AF_PP_2MHZ);
    USART1->BRR = 69;  USART1->CR1 = (1u << 13) | (1u << 3);

    AFIO->EXTICR[0] = 0;               /* EXTI0 listens to PA0 */
    EXTI->FTSR |= 1u;                  /* falling edge */
    EXTI->IMR  |= 1u;                  /* unmask line 0 */
    NVIC_SetPriority(EXTI0_IRQn, 1);   /* button is more urgent than the timer */
    NVIC_EnableIRQ(EXTI0_IRQn);

    SysTick->LOAD = 8000 - 1;  SysTick->CTRL = 7;   /* 1 ms tick for the debounce check */
    TIM2->PSC = 7999;  TIM2->ARR = 499;   /* 8 MHz / 8000 / 500 = 2 Hz */
    TIM2->DIER = 1;  TIM2->CR1 = 1;
    NVIC_SetPriority(TIM2_IRQn, 5);
    NVIC_EnableIRQ(TIM2_IRQn);

    uart_puts("Interrupts demo: press the button\r\n");
    uint32_t shown = 0;
    for (;;) {
        if (presses != shown) {
            shown = presses;
            GPIOA->ODR ^= 1u << 5;     /* toggle the LED on PA5 */
            uart_puts("presses = "); uart_num(shown); uart_puts("\r\n");
        }
    }
}
