#include <stdint.h>
#include "stm32f1.h"
/* 4-digit multiplexed display (common cathode). Segments A..G,DP = PA0..PA7, digit selects DIG1..DIG4 = PB12..PB15.
   A SysTick interrupt shows one digit per millisecond (250 Hz refresh); main() counts up. */
static const uint8_t T[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F};
static volatile uint32_t number, scan;
void SysTick_Handler(void) {
    static const uint32_t place[4] = {1000, 100, 10, 1};
    GPIOB->ODR |= 0xF000u;                                    /* blank all digits first */
    GPIOA->ODR = (GPIOA->ODR & ~0xFFu) | T[(number / place[scan]) % 10];
    GPIOB->ODR &= ~(1u << (12 + scan));                       /* then enable one */
    scan = (scan + 1) & 3;
}
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    for (int i = 0; i < 8; i++) gpio_cfg(GPIOA, i, GPIO_OUT_PP_2MHZ);
    for (int i = 12; i < 16; i++) gpio_cfg(GPIOB, i, GPIO_OUT_PP_2MHZ);
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    for (;;) { for (volatile uint32_t i = 0; i < 80000; i++); number = (number + 1) % 10000; }
}
