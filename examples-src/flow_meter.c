/* Water flow meter: a YF-S201 flow sensor counted by TIM4 in hardware (external clock mode 1 on TI1 = PB6), shown once a second.
   The usual figure is 7.5 pulses a second per L/min, i.e. 450 pulses a litre:
       flow (L/min) = pulses in one second / 7.5        volume (litres) = all pulses / 450
   The maker's own table agrees near 12 L/min (90.2 pulses a second) but gives about 8 % more at 2-10 L/min (49.3 at 6 L/min),
   so at low flow this reads a little high, as a real sensor does: for exact numbers, calibrate with a measured volume of water.
   TIM4 counts the pulses by itself, so the CPU only reads and clears the counter once a second (SysTick).
   The sensor needs 5 V (it does not work below about 4.5 V) and its OUT is then a 5 V signal: PB6 is 5 V tolerant, the pins
   PA0-PA7 are not. Wiring: VCC to 5V, GND to GND, OUT to PB6. Set the flow in the sensor's inspector (below about 1 L/min the
   turbine does not turn). Messages on USART1 (PA9) at 115200 baud. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void tx(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void say(const char *s) { while (*s) tx(*s++); }
static void num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) tx(b[--i]); }
static void fixed(uint32_t v, int d) { uint32_t p = 1; for (int i = 0; i < d; i++) p *= 10; num(v / p); tx('.'); for (uint32_t q = p / 10; q; q /= 10) tx((char)('0' + v / q % 10)); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM4EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);              /* USART1 TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOB, 6, GPIO_IN_FLOATING);             /* TIM4_CH1: the sensor's OUT (it has its own pull-up) */

    TIM4->CCMR1 = TIM_CCMR1_CC1S_0 | (3u << TIM_CCMR1_IC1F_Pos);   /* TI1 as an input, filtered (8 samples) */
    TIM4->SMCR = (5u << TIM_SMCR_TS_Pos) | (7u << TIM_SMCR_SMS_Pos); /* trigger = TI1FP1, external clock mode 1: count its rising edges */
    TIM4->ARR = 0xFFFF;
    TIM4->CR1 = TIM_CR1_CEN;

    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;  /* 1 ms tick */
    say("YF-S201 flow meter on PB6 (TIM4 counts the pulses)\r\n");
    uint32_t total = 0, next = 1000;
    for (;;) {
        if ((int32_t)(ms - next) >= 0) {
            next += 1000;
            uint32_t n = TIM4->CNT; TIM4->CNT = 0;    /* pulses in the last second */
            total += n;
            say("flow "); fixed(n * 4 / 3, 1);         /* n / 7.5 L/min, with one decimal: n x 10 / 7.5 = n x 4 / 3 */
            say(" L/min, total "); fixed(total * 20 / 9, 3);   /* total / 450 litres, in mL: total x 1000 / 450 */
            say(" L\r\n");
        }
    }
}
