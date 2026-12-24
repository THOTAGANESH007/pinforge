#include <stdint.h>
#include "stm32f4xx.h"

/* NUCLEO-F411RE: the blue USER button B1 (PC13) as an interrupt. A press pulls PC13 low; the falling edge goes through
   SYSCFG (which port drives EXTI line 13) and EXTI line 13 to the NVIC, and EXTI15_10_IRQHandler toggles LD2 (PA5) at once.
   A button chatters for a few ms when pressed and released, so the handler masks line 13 after the first edge; the main loop
   re-arms it only when B1 has been up for 20 ms. Between events the CPU sleeps in WFI. */
static volatile uint32_t ms, presses, up_since;
static volatile int armed = 1;
void SysTick_Handler(void) { ms++; }

void EXTI15_10_IRQHandler(void) {
    if (EXTI->PR & EXTI_PR_PR13) {
        EXTI->PR = EXTI_PR_PR13;                        /* write 1 to clear, or the interrupt comes back at once */
        EXTI->IMR &= ~EXTI_IMR_MR13;                    /* ignore the chatter until B1 is released */
        GPIOA->ODR ^= 1u << 5;
        presses++;
        armed = 0;
    }
}

static void putc_(char c) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

int main(void) {
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN | RCC_AHB1ENR_GPIOCEN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN;
    RCC->APB2ENR |= RCC_APB2ENR_SYSCFGEN;               /* SYSCFG holds the EXTI port selection: no clock, no interrupt */
    gpio_mode(GPIOA, 5, GPIO_OUT);                      /* LD2 */
    gpio_mode(GPIOC, 13, GPIO_IN);                      /* B1, pulled up on the board */
    gpio_af(GPIOA, 2, 7);                               /* USART2 TX to the ST-LINK */
    USART2->BRR = 139;                                  /* 16 MHz / 115200 */
    USART2->CR1 = USART_CR1_UE | USART_CR1_TE;

    SYSCFG->EXTICR[3] = (SYSCFG->EXTICR[3] & ~SYSCFG_EXTICR4_EXTI13) | SYSCFG_EXTICR4_EXTI13_PC;   /* line 13 = port C */
    EXTI->FTSR |= EXTI_FTSR_TR13;                       /* falling edge = press */
    EXTI->PR = EXTI_PR_PR13;
    EXTI->IMR |= EXTI_IMR_MR13;
    NVIC_EnableIRQ(EXTI15_10_IRQn);

    SysTick->LOAD = 16000 - 1;                          /* 1 ms at 16 MHz */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;

    puts_("Press B1: the interrupt toggles LD2\r\n");
    uint32_t shown = 0;
    for (;;) {
        __WFI();                                        /* sleep until the next interrupt (SysTick or B1) */
        if (presses != shown) {
            shown = presses;
            puts_("B1 interrupt #"); putu(shown); puts_(GPIOA->ODR & (1u << 5) ? ": LD2 on\r\n" : ": LD2 off\r\n");
        }
        if (!armed) {                                   /* re-arm once B1 has been released for 20 ms */
            if (!(GPIOC->IDR & (1u << 13))) up_since = ms;
            else if (ms - up_since >= 20) { EXTI->PR = EXTI_PR_PR13; armed = 1; EXTI->IMR |= EXTI_IMR_MR13; }
        }
    }
}
