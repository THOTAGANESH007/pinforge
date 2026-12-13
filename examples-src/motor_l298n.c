#include <stdint.h>
#include "stm32f1.h"

/* DC motor on an L298N driver, speed set by PWM on ENA.
     PA0 = TIM2 channel 1 PWM -> ENA (ENA jumper taken off), PA1 -> IN1, PA2 -> IN2.
     Motor supply: 7.4 V (two Li-ion cells) on 12V and GND; the module's regulator makes its own 5 V. GND also goes to the board GND.
   L298 truth table: IN1 = 1, IN2 = 0 forward; IN1 = 0, IN2 = 1 reverse; IN1 = IN2 brake (fast stop); ENA = 0 coast (free-running stop).
   The bridge drops about 2 V, so the 6 V motor gets about 5.4 V at full speed.
   TIM2: 8 MHz / (PSC + 1 = 8) = 1 MHz, ARR = 999 -> 1 kHz; CCR1 = duty in tenths of a percent. Serial console on USART1 at 115200 baud. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
static void puts_(const char *s) { for (; *s; s++) { while (!(USART1->SR & 0x80)) { } USART1->DR = (uint32_t)*s; } }
static void putn(unsigned v) { char b[6]; int i = 5; b[i] = 0; do { b[--i] = '0' + v % 10; v /= 10; } while (v && i); puts_(b + i); }
static void speed(unsigned pct) { TIM2->CCR1 = pct * 10; }
static void ramp(const char *dir) {
    for (unsigned p = 0; p <= 100; p += 20) { speed(p); puts_(dir); puts_(" "); putn(p); puts_(" %\r\n"); delay_ms(500); }
    for (int p = 80; p >= 0; p -= 20) { speed(p); delay_ms(300); }
}

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    RCC->APB2ENR |= (1u << 2) | (1u << 14); RCC->APB1ENR |= 1u;       /* GPIOA, USART1, TIM2 */
    GPIOA->CRL = (GPIOA->CRL & ~0xFFFu) | 0x22Bu;                     /* PA0 alternate-function push-pull, PA1 / PA2 outputs */
    GPIOA->CRH = (GPIOA->CRH & ~0xF0u) | 0xB0u;
    USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    TIM2->PSC = 7; TIM2->ARR = 999; TIM2->CCR1 = 0; TIM2->CCMR1 = 0x68; TIM2->CCER = 1; TIM2->EGR = 1; TIM2->CR1 = 0x81;   /* PWM mode 1 */
    for (;;) {
        GPIOA->BSRR = 1u << 1; GPIOA->BRR = 1u << 2; ramp("forward");
        speed(100); GPIOA->BSRR = 3u << 1; puts_("brake\r\n"); delay_ms(700);
        GPIOA->BRR = 1u << 1; GPIOA->BSRR = 1u << 2; ramp("reverse");
        speed(100); delay_ms(500); speed(0); puts_("coast\r\n"); delay_ms(1200);
    }
}
