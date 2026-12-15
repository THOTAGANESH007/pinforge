/* Reference solution (practice, Blue Pill): interrupt-driven pedestrian crossing. Car lights: red PB10, yellow PB11, green PB12.
   Pedestrian lights: red PB13, green PB14. Pedestrian button on PA0 (EXTI line 0) to GND. 8 MHz HSI. */
#include <stdint.h>
#include "stm32f1.h"

#define CAR_R (1u << 10)
#define CAR_Y (1u << 11)
#define CAR_G (1u << 12)
#define WALK_R (1u << 13)
#define WALK_G (1u << 14)
#define ALL (CAR_R | CAR_Y | CAR_G | WALK_R | WALK_G)

static volatile uint32_t ms, request;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }
static void lights(uint32_t on) { GPIOB->BSRR = on | ((ALL & ~on) << 16); }

static volatile uint32_t walking;
void EXTI0_IRQHandler(void) {
    EXTI->PR = 1u << 0;                          /* clear the flag (write 1) */
    if (!walking) request = 1;                   /* a press while people cross is not a new request */
}

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN;
    for (int p = 10; p <= 14; p++) gpio_cfg(GPIOB, p, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL); GPIOA->BSRR = 1u << 0;
    lights(CAR_G | WALK_R);

    AFIO->EXTICR[0] &= ~0xFu;                    /* line 0 from port A */
    EXTI->FTSR |= 1u << 0;                       /* falling edge */
    EXTI->PR = 1u << 0;
    EXTI->IMR |= 1u << 0;
    NVIC_EnableIRQ(EXTI0_IRQn);

    uint32_t green_since = ms;
    for (;;) {
        if (!request || ms - green_since < 2000) continue;   /* cars keep green for at least 2 s */
        lights(CAR_Y | WALK_R);   delay_ms(500);
        lights(CAR_R | WALK_R);   delay_ms(300);
        walking = 1; request = 0;
        lights(CAR_R | WALK_G);   delay_ms(1500);
        lights(CAR_R | WALK_R);   delay_ms(300);
        walking = 0; request = 0;
        lights(CAR_G | WALK_R);   green_since = ms;
    }
}
