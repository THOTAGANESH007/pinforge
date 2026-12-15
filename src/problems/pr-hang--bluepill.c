/* Reference solution (practice, Blue Pill): a controller that recovers from a hang. Heartbeat LED on PA5, COUNT button on PA0,
   FAULT button on PA1 (hangs the program). The IWDG (40 kHz LSI) resets the chip 0.5 s after the main loop stops reloading it;
   the count and the number of watchdog resets live in the backup registers BKP_DR1 / DR2, which survive the reset. */
#include <stdint.h>
#include "stm32f1.h"

#define LED   (1u << 5)
#define COUNT (1u << 0)
#define FAULT (1u << 1)

static volatile uint32_t ms, presses;
static uint32_t level = 1, n = 10;              /* the COUNT button, debounced: 10 ms of the same level */
void SysTick_Handler(void) {
    ms++;
    if (GPIOA->IDR & COUNT) { if (n < 10) n++; } else if (n > 0) n--;
    if (n == 0 && level) { level = 0; presses++; } else if (n == 10) level = 1;
}

static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int k = 0; do { b[k++] = '0' + v % 10; v /= 10; } while (v); while (k) putc_(b[--k]); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL); gpio_cfg(GPIOA, 1, GPIO_IN_PULL); GPIOA->BSRR = COUNT | FAULT;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    RCC->APB1ENR |= RCC_APB1ENR_PWREN | RCC_APB1ENR_BKPEN;
    PWR->CR |= PWR_CR_DBP;                      /* the backup registers may be written */
    uint32_t cause = RCC->CSR;
    RCC->CSR |= RCC_CSR_RMVF;                   /* clear the reset flags for next time */
    if (cause & RCC_CSR_PORRSTF) { BKP->DR1 = 0; BKP->DR2 = 0; }      /* a real power-on: start from 0 */
    if (cause & RCC_CSR_IWDGRSTF) {
        BKP->DR2 = BKP->DR2 + 1;
        puts_("recovered from a hang (watchdog), resets: "); put_uint(BKP->DR2); puts_("\r\n");
    } else puts_("power-on\r\n");
    puts_("count "); put_uint(BKP->DR1); puts_("\r\n");

    IWDG->KR = 0xCCCC;                          /* start (it cannot be stopped) */
    IWDG->KR = 0x5555;                          /* unlock PR and RLR */
    IWDG->PR = 3;                               /* 40 kHz / 32 = 1250 Hz */
    IWDG->RLR = 625 - 1;                        /* 625 / 1250 Hz = 0.5 s */
    IWDG->KR = 0xAAAA;

    uint32_t seen = 0, next = 250;
    for (;;) {
        if (ms >= next) { next += 250; GPIOA->ODR ^= LED; }
        if (presses != seen) {
            seen = presses;
            BKP->DR1 = BKP->DR1 + 1;            /* the count lives in the backup domain */
            puts_("count "); put_uint(BKP->DR1); puts_("\r\n");
        }
        if (!(GPIOA->IDR & FAULT)) { puts_("fault: hanging\r\n"); for (;;) { } }   /* the bug */
        IWDG->KR = 0xAAAA;                      /* only here: the main loop went round */
    }
}
