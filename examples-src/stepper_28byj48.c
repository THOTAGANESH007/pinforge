#include <stdint.h>
#include "stm32f1.h"

/* 28BYJ-48 stepper on a ULN2003 board: IN1-IN4 = PB12-PB15; + to the board's 5V pin, - to GND.
   Half steps A, AB, B, BC, C, CD, D, DA: 4096 per turn (5.625 degrees / 64). One step every 2 ms = 500 steps a second, inside the start rate
   the data sheet guarantees (600 a second from standstill); much faster steps from standstill are missed and the motor stalls.
   It turns a quarter of a turn (1024 steps) clockwise, waits, comes back, and turns the coils off while it waits. USART1 at 115200 baud. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
static void puts_(const char *s) { for (; *s; s++) { while (!(USART1->SR & 0x80)) { } USART1->DR = (uint32_t)*s; } }
static const uint8_t HALF[8] = { 1, 3, 2, 6, 4, 12, 8, 9 };   /* bit 0 = coil A (IN1) ... bit 3 = coil D (IN4) */
static int k;
static void coils(uint32_t b) { GPIOB->BSRR = ((~b & 0xFu) << (12 + 16)) | (b << 12); }   /* set and clear in one write */
static void steps(int n, int dir) { for (int i = 0; i < n; i++) { k = (k + dir) & 7; coils(HALF[k]); delay_ms(2); } }

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    RCC->APB2ENR |= (1u << 2) | (1u << 3) | (1u << 14);               /* GPIOA, GPIOB, USART1 */
    GPIOB->CRH = (GPIOB->CRH & 0x0000FFFFu) | 0x22220000u;            /* PB12-PB15 push-pull outputs */
    GPIOA->CRH = (GPIOA->CRH & ~0xF0u) | 0xB0u;
    USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    for (;;) {
        puts_("90 degrees clockwise\r\n"); steps(1024, 1);
        coils(0); delay_ms(800);
        puts_("back to 0\r\n"); steps(1024, -1);
        coils(0); delay_ms(800);
    }
}
