/* Stepper motor: a NEMA 17 driven by an A4988 driver board, with a speed ramp.
   The A4988 moves the motor one microstep for each rising edge on STEP, in the direction set by DIR; EN low switches its outputs on.
   The board's DIP switch is set to 1/16 microsteps (all three on), so one turn is 200 full steps x 16 = 3200 microsteps.
   A stepper cannot start at full speed: from standstill this motor follows about 1000 full steps a second. The program starts at
   300, speeds up steadily (constant acceleration) to 1200 full steps a second (6 turns a second), and slows down the same way
   before it stops: 5 turns one way, a pause, 5 turns back.
   TIM2 counts microseconds; each step is timed from the one before, and the STEP pulse is 2 us high (the A4988 needs 1 us).
   Wiring: STEP PA0, DIR PA1, EN PA2, VDD to 3V3 and GND to GND (the logic side), VMOT and GND to a 12 V supply (the motor side),
   the supply's - to the board's GND. Motor: black 2B, green 2A (coil A), red 1A, blue 1B (coil B).
   The current limit is set with Vref on the driver (0.6 V = 0.75 A a coil). Messages on USART1 (PA9) at 115200 baud. */
#include <stdint.h>
#include "stm32f1.h"

#define V0    4800u     /* start speed: 300 full steps a second, in microsteps a second (x 16) */
#define VMAX  19200u    /* top speed: 1200 full steps a second */
#define ACC   32000u    /* acceleration: 2000 full steps a second, every second */

static void tx(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void say(const char *s) { while (*s) tx(*s++); }
static void num(int32_t v) { char b[11]; int i = 0; if (v < 0) { tx('-'); v = -v; } do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) tx(b[--i]); }
static uint16_t us(void) { return (uint16_t)TIM2->CNT; }
static void wait_us(uint32_t n) { while (n > 50000) { uint16_t t = us(); while ((uint16_t)(us() - t) < 50000); n -= 50000; } uint16_t t = us(); while ((uint16_t)(us() - t) < n); }

static int32_t pos;   /* where the program thinks the motor is, in microsteps */

static void move(int32_t steps) {
    GPIOA->BSRR = steps > 0 ? 1u << 1 : 1u << (1 + 16);   /* DIR: high = one way, low = the other */
    wait_us(5);                                          /* DIR set well before the first STEP (the A4988 needs 200 ns) */
    uint32_t n = steps > 0 ? (uint32_t)steps : (uint32_t)-steps, v = V0;
    uint16_t t = us();
    for (uint32_t i = 0; i < n; i++) {
        uint32_t gap = 1000000u / v;                     /* microseconds until this step */
        while ((uint16_t)(us() - t) < gap);
        t += (uint16_t)gap;
        GPIOA->BSRR = 1u << 0;                           /* STEP high ... */
        uint16_t h = us(); while ((uint16_t)(us() - h) < 2);
        GPIOA->BSRR = 1u << 16;                          /* ... and low: one microstep */
        uint32_t left = n - i - 1, stop = (v * v - V0 * V0) / (2 * ACC);   /* microsteps needed to slow down to V0 */
        if (left <= stop) { uint32_t dv = ACC * gap / 1000000u; v = v > V0 + dv ? v - dv : V0; }
        else if (v < VMAX) { v += ACC * gap / 1000000u; if (v > VMAX) v = VMAX; }
    }
    pos += steps;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);                 /* USART1 TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    TIM2->PSC = 7; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;   /* 1 MHz */
    GPIOA->BSRR = 7u << 16;                              /* STEP, DIR, EN low (EN low = outputs on) */
    gpio_cfg(GPIOA, 0, GPIO_OUT_PP_2MHZ);                /* STEP */
    gpio_cfg(GPIOA, 1, GPIO_OUT_PP_2MHZ);                /* DIR */
    gpio_cfg(GPIOA, 2, GPIO_OUT_PP_2MHZ);                /* EN */
    wait_us(10000);                                      /* the A4988 needs 1 ms after power-up before the first step */
    say("A4988 + NEMA 17, 1/16 microsteps (3200 a turn)\r\n");
    for (;;) {
        say("5 turns forward, up to 1200 full steps a second\r\n");
        move(5 * 3200);
        say("position "); num(pos); say(" microsteps\r\n");
        wait_us(500000);
        say("5 turns back\r\n");
        move(-5 * 3200);
        say("position "); num(pos); say(" microsteps\r\n");
        wait_us(500000);
    }
}
