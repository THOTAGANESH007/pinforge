#include <stdint.h>
#include "lpc17xx.h"

/* Module test 5: interrupt-driven traffic light. Car lights: red P1.18, yellow P1.19, green P1.20.
   Pedestrian lights: red P1.21, green P1.23. Pedestrian button on P2.11 (EINT1) to GND. CCLK = 4 MHz. */
#define CAR_R (1u << 18)
#define CAR_Y (1u << 19)
#define CAR_G (1u << 20)
#define WALK_R (1u << 21)
#define WALK_G (1u << 23)
#define ALL (CAR_R | CAR_Y | CAR_G | WALK_R | WALK_G)

static volatile uint32_t ms, request;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }
static void lights(uint32_t on) { LPC_GPIO1->FIOCLR = ALL & ~on; LPC_GPIO1->FIOSET = on; }

static volatile uint32_t walking;
void EINT1_IRQHandler(void) {
    LPC_SC->EXTINT = 1u << 1;                   /* clear the flag (write 1) */
    if (!walking) request = 1;                  /* a press while people cross is not a new request */
}

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_GPIO1->FIODIR |= ALL;
    lights(CAR_G | WALK_R);

    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~(3u << 22)) | (1u << 22);   /* P2.11 = EINT1 */
    LPC_SC->EXTMODE |= 1u << 1;                 /* edge */
    LPC_SC->EXTPOLAR &= ~(1u << 1);             /* falling */
    LPC_SC->EXTINT = 1u << 1;
    NVIC_EnableIRQ(EINT1_IRQn);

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
