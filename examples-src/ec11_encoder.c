/* EC11 rotary encoder read by TIM2 in encoder mode: S1 on PA0 (TIM2_CH1), S2 on PA1 (TIM2_CH2), the push switch KEY on PA2.
   The timer counts every edge of both outputs, up or down depending on which one changes first, so one click of a
   20-detent EC11 (one full quadrature cycle) is 4 counts. Contact bounce on one output only moves the count back and
   forth by one, so encoder mode needs no software debouncing; the input filter (IC1F / IC2F) removes the shortest spikes.
   Press the knob (KEY) to set the position back to 0. KEY switches to GND and the module has no pull-up on it: PA2 uses
   the chip's pull-up. Wiring: 5V pin of the module to 3V3 (S1 and S2 are pulled up to that pin: PA0 / PA1 are not 5 V
   tolerant), GND to GND. Turn the knob with the buttons in its inspector. Messages on USART1 (PA9) at 115200 baud. */
#include <stdint.h>
#include "stm32f1.h"

static void tx(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void say(const char *s) { while (*s) tx(*s++); }
static void num(int32_t v) { char b[12]; int i = 0; uint32_t u = v < 0 ? -v : v; do { b[i++] = (char)('0' + u % 10); u /= 10; } while (u); if (v < 0) tx('-'); while (i) tx(b[--i]); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);          /* USART1 TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOA, 0, GPIO_IN_FLOATING);         /* S1, pulled up on the module */
    gpio_cfg(GPIOA, 1, GPIO_IN_FLOATING);         /* S2, pulled up on the module */
    gpio_cfg(GPIOA, 2, GPIO_IN_PULL); GPIOA->ODR |= 1u << 2;   /* KEY: input with the pull-up on */

    TIM2->CCMR1 = TIM_CCMR1_CC1S_0 | TIM_CCMR1_CC2S_0         /* CC1 <- TI1, CC2 <- TI2 */
                | (3u << TIM_CCMR1_IC1F_Pos) | (3u << TIM_CCMR1_IC2F_Pos);   /* input filter: 8 samples at 8 MHz */
    TIM2->SMCR = 3u;                              /* encoder mode 3: count on both edges of TI1 and TI2 */
    TIM2->ARR = 0xFFFF;
    TIM2->CNT = 0;
    TIM2->CR1 = TIM_CR1_CEN;

    say("EC11 on PA0 / PA1 (TIM2 encoder mode), KEY on PA2\r\n");
    int32_t shown = 0; uint32_t keyMs = 0, keyWas = 1;
    for (;;) {
        int32_t pos = (int16_t)TIM2->CNT / 4;     /* 4 counts per click */
        if (pos != shown) { shown = pos; say("position: "); num(pos); say("\r\n"); }
        uint32_t key = (GPIOA->IDR >> 2) & 1u;    /* 0 = pressed */
        if (key != keyWas) { keyMs = 0; keyWas = key; }
        else if (keyMs < 20000 && ++keyMs == 20000 && !key) {   /* the same level for a while: not bounce */
            TIM2->CNT = 0; shown = 0; say("KEY: position set to 0\r\n");
        }
    }
}
