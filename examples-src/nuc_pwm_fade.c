#include <stdint.h>
#include "stm32f4xx.h"

/* NUCLEO-F411RE: LD2 fades in and out. PA5 is TIM2 channel 1 (alternate function 1), so the timer drives the LED with PWM
   by itself: 1 kHz, the duty cycle (CCR1 / ARR) sets the brightness. Our eyes see brightness roughly as the square of the
   duty cycle's steps, so the program squares a 0..100 % ramp to make the fade look even. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void putc_(char c) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

int main(void) {
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN | RCC_APB1ENR_USART2EN;
    gpio_af(GPIOA, 5, 1);                               /* PA5 = TIM2_CH1 (AF1) */
    gpio_af(GPIOA, 2, 7);                               /* PA2 = USART2_TX (AF7) */
    USART2->BRR = 139;                                  /* 16 MHz / 115200 */
    USART2->CR1 = USART_CR1_UE | USART_CR1_TE;

    TIM2->PSC = 16 - 1;                                 /* 16 MHz / 16 = 1 MHz timer clock */
    TIM2->ARR = 1000 - 1;                               /* 1000 counts = 1 kHz PWM */
    TIM2->CCR1 = 0;
    TIM2->CCMR1 = (6u << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE;   /* PWM mode 1, CCR1 preloaded (changes at the next period) */
    TIM2->CCER = TIM_CCER_CC1E;                         /* channel 1 output on */
    TIM2->CR1 = TIM_CR1_ARPE;
    TIM2->EGR = TIM_EGR_UG;                             /* load PSC / ARR / CCR1 now */
    TIM2->CR1 |= TIM_CR1_CEN;

    SysTick->LOAD = 16000 - 1;                          /* 1 ms */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;

    puts_("LD2 fading: TIM2 channel 1 PWM on PA5, 1 kHz\r\n");
    int level = 0, dir = 1;                             /* 0..100 % */
    uint32_t next = 0, cycles = 0;
    for (;;) {
        if (ms < next) continue;
        next += 10;                                     /* 100 steps up + 100 down = 2 s per breath */
        level += dir;
        if (level >= 100) dir = -1;
        if (level <= 0) {
            dir = 1;
            cycles++; puts_("breath "); putu(cycles); puts_("\r\n");
        }
        TIM2->CCR1 = (uint32_t)(level * level) / 10;    /* 0..1000 = 0..100 % duty */
    }
}
