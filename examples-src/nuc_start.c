#include <stdint.h>
#include "stm32f4xx.h"

/* NUCLEO-F411RE start here. Everything is on the board itself:
   the green LED LD2 on PA5, the blue USER button B1 on PC13 (the board has its own pull-up: pressed = 0),
   and USART2 on PA2 (TX) / PA3 (RX), which the ST-LINK passes to the PC as a serial port (the Serial Monitor here).
   The chip runs from its internal 16 MHz HSI oscillator. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void uart2_init(void) {
    gpio_af(GPIOA, 2, 7);                               /* PA2 = USART2_TX (AF7) */
    gpio_af(GPIOA, 3, 7);                               /* PA3 = USART2_RX (AF7) */
    USART2->BRR = 139;                                  /* 16 MHz / 115200 = 138.9 */
    USART2->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;
}
static void putc_(char c) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

int main(void) {
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN | RCC_AHB1ENR_GPIOCEN;   /* clocks first, or the GPIO registers ignore writes */
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN;
    gpio_mode(GPIOA, 5, GPIO_OUT);                      /* LD2 */
    gpio_mode(GPIOC, 13, GPIO_IN);                      /* B1: no internal pull needed, the board has one */
    uart2_init();
    SysTick->LOAD = 16000 - 1;                          /* 1 ms at 16 MHz */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;                                  /* processor clock, interrupt, enable */

    puts_("Hello from the NUCLEO-F411RE!\r\n");
    uint32_t next = 500, last = 0, presses = 0, changed = 0;
    int stable = 1;                                     /* the button's debounced level (1 = released) */
    for (;;) {
        if (ms >= next) { next += 500; GPIOA->ODR ^= 1u << 5; }   /* blink LD2 twice a second */
        int now = (GPIOC->IDR >> 13) & 1;
        /* A real button bounces for a few ms: accept a new level only after it has held for 20 ms. */
        if (now == stable) changed = ms;
        else if (ms - changed >= 20) {
            stable = now;
            if (!now) { presses++; puts_("B1 pressed, count = "); putu(presses); puts_("\r\n"); }
        }
        if (ms - last >= 2000) { last = ms; puts_("uptime "); putu(ms / 1000); puts_(" s\r\n"); }
    }
}
