#include <stdint.h>
#include "stm32f1.h"

/* Relay module on PA1 switching a lamp (an LED with a 220 ohm resistor) from the board's 5V pin, on for 1 s, off for 1 s.
   The module is set to high-level trigger: IN high = relay on (with the usual low-level setting a 3.3 V pin may not switch a 5 V module fully off).
   The contacts move about 8 ms after IN changes (data sheet: within 10 ms on, 5 ms off). COM connects to NC at rest and to NO when on.
   Wiring: relay VCC to 5V, GND to GND, IN to PA1; COM to 5V, NO to the LED's anode, the LED's cathode through the resistor to GND.
   Serial console on USART1 (PA9) at 115200 baud. 8 MHz internal clock. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
static void puts_(const char *s) { for (; *s; s++) { while (!(USART1->SR & 0x80)) { } USART1->DR = (uint32_t)*s; } }

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms tick */
    RCC->APB2ENR |= (1u << 2) | (1u << 14);                           /* GPIOA, USART1 */
    GPIOA->CRL = (GPIOA->CRL & ~0xF0u) | 0x20u;                       /* PA1 push-pull output, 2 MHz */
    GPIOA->CRH = (GPIOA->CRH & ~0xF0u) | 0xB0u;                       /* PA9 = USART1 TX */
    USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);           /* 115200 baud, 8N1 */
    puts_("Relay on PA1: 1 s on, 1 s off\r\n");
    for (;;) {
        GPIOA->BSRR = 1u << 1;  puts_("relay ON  (COM-NO closed: lamp on)\r\n");  delay_ms(1000);
        GPIOA->BRR = 1u << 1;   puts_("relay OFF (COM-NC closed: lamp off)\r\n"); delay_ms(1000);
    }
}
