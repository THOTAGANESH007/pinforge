#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice, Blue Pill): a command line over USART1 (PA9 TX, PA10 RX), 115200 baud, 8N1. LED on PA5.
   Characters arrive by the USART1 receive interrupt into a ring buffer; the main loop echoes them, handles Backspace, and runs a
   command at Enter. Commands: led on, led off, status, help. 8 MHz HSI. */
#define LED (1u << 5)

static volatile char rx[64];
static volatile uint32_t rx_in, rx_out;
void USART1_IRQHandler(void) {
    while (USART1->SR & (1u << 5)) {             /* RXNE: reading DR clears it */
        char c = USART1->DR;
        uint32_t next = (rx_in + 1) % 64;
        if (next != rx_out) { rx[rx_in] = c; rx_in = next; }
    }
}

static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static int is(const char *a, int n, const char *b) { int i = 0; while (i < n && b[i] && a[i] == b[i]) i++; return i == n && !b[i]; }

static void run(const char *line, int len) {
    if (is(line, len, "led on")) { GPIOA->BSRR = LED; puts_("LED is on\r\n"); }
    else if (is(line, len, "led off")) { GPIOA->BRR = LED; puts_("LED is off\r\n"); }
    else if (is(line, len, "status")) puts_(GPIOA->ODR & LED ? "LED is on\r\n" : "LED is off\r\n");
    else if (is(line, len, "help")) puts_("commands: led on, led off, status, help\r\n");
    else { puts_("unknown command: "); for (int i = 0; i < len; i++) putc_(line[i]); puts_("\r\n"); }
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);                 /* TX; RX (PA10) is a floating input after reset */
    USART1->BRR = 69;                                    /* 8 MHz / 115200 */
    USART1->CR1 = (1u << 13) | (1u << 5) | (1u << 3) | (1u << 2);   /* UE, RXNEIE, TE, RE */
    NVIC_EnableIRQ(USART1_IRQn);
    puts_("command line ready\r\n> ");

    static char line[32];
    int len = 0, too_long = 0;
    for (;;) {
        if (rx_out == rx_in) continue;
        char c = rx[rx_out]; rx_out = (rx_out + 1) % 64;
        if (c == '\r' || c == '\n') {
            puts_("\r\n");
            if (too_long) puts_("line too long\r\n");
            else if (len) run(line, len);
            len = 0; too_long = 0;
            puts_("> ");
        } else if (c == '\b' || c == 0x7F) {
            if (len) { len--; puts_("\b \b"); }      /* take the character off the screen too */
        } else if (len < (int)sizeof line) { line[len++] = c; putc_(c); }
        else too_long = 1;
    }
}
