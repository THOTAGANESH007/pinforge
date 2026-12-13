/* USART1 (PA9 / PA10) at 115200 baud (BRR 69 at 8 MHz) with a 9-bit word and even parity: 8 data bits + parity = 8E1 on the wire.
   Prints a line, then keeps every received word with SR (PE bit 0, FE bit 1): res[0] = count, res[1..] = DR (9 bits) | SR << 16. Test: tests/e2e_terminal.js */
#include <stdint.h>
#include "stm32f1.h"
volatile uint32_t res[40];
static void put(char c) { while (!(USART1->SR & 0x80)) { } USART1->DR = (uint32_t)c; }
int main(void) {
  RCC->APB2ENR |= (1u << 2) | (1u << 14);                       /* IOPA, USART1 */
  GPIOA->CRH = (GPIOA->CRH & ~0xF0u) | 0xB0u;                   /* PA9 alternate-function push-pull, PA10 input */
  USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 12) | (1u << 10) | (1u << 3) | (1u << 2);   /* UE, M, PCE, TE, RE */
  for (const char *s = "Hello FMT\r\n"; *s; s++) put(*s);
  for (;;) { uint32_t s = USART1->SR; if (s & 0x20) { uint32_t d = USART1->DR; if (res[0] < 39) res[1 + res[0]++] = d | (s & 3) << 16; } }
}
