#include <stdint.h>
#include "lpc17xx.h"
/* Motors group (tests/e2e_motors.js). CCLK = 4 MHz (IRC), SysTick every 100 us. At each wait(n) the program stops until the test writes n to go.
   Relay IN = P0.4 (low trigger); L298N IN1 = P0.0, IN2 = P0.1, ENA = P2.0 (GPIO, then PWM1.1); stepper IN1-IN4 = P0.6-P0.9; vibration IN = P0.5. */
volatile uint32_t phase, go, t100;
void SysTick_Handler(void) { t100++; }
static void wait(uint32_t p) { phase = p; while (go != p) { } }
static void dly(uint32_t n100) { uint32_t t = t100; while (t100 - t < n100) { } }   /* in 100 us units */
static const uint8_t HALF[8] = { 1, 3, 2, 6, 4, 12, 8, 9 };   /* A, AB, B, BC, C, CD, D, DA */
static void coils(uint32_t b) { LPC_GPIO0->FIOPIN = (LPC_GPIO0->FIOPIN & ~(0xFu << 6)) | (b & 0xF) << 6; }
static void steps(int n, uint32_t gap100, int dir) { static int k; for (int i = 0; i < n; i++) { k = (k + dir) & 7; coils(HALF[k]); dly(gap100); } }
int main(void) {
  SysTick->LOAD = 400 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
  LPC_GPIO0->FIOSET = 1u << 4;                                       /* relay off (low trigger) before the pin becomes an output */
  LPC_GPIO0->FIODIR |= (1u << 0) | (1u << 1) | (1u << 4) | (1u << 5) | (0xFu << 6);
  LPC_GPIO2->FIODIR |= 1u;
  wait(1);
  LPC_GPIO0->FIOCLR = 1u << 4; wait(2);                              /* relay on */
  LPC_GPIO0->FIOSET = 1u << 4; wait(3);                              /* relay off */
  LPC_GPIO0->FIOSET = 1u << 0; LPC_GPIO0->FIOCLR = 1u << 1; wait(4); /* forward (ENA jumper on) */
  LPC_GPIO0->FIOCLR = 1u << 0; LPC_GPIO0->FIOSET = 1u << 1; wait(5); /* reverse */
  LPC_GPIO0->FIOSET = 3u; wait(6);                                   /* IN1 = IN2: brake */
  LPC_GPIO0->FIOSET = 1u << 0; LPC_GPIO0->FIOCLR = 1u << 1; LPC_GPIO2->FIOSET = 1u; wait(7);   /* forward again, ENA = pin, high */
  LPC_GPIO2->FIOCLR = 1u; wait(8);                                   /* ENA low: coast */
  LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~3u) | 1u;            /* P2.0 = PWM1.1, 1 kHz, 50 % */
  LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 1000; LPC_PWM1->MR1 = 500; LPC_PWM1->MCR = 2; LPC_PWM1->LER = 3; LPC_PWM1->PCR = 1u << 9; LPC_PWM1->TCR = 2; LPC_PWM1->TCR = 9;
  wait(9);
  LPC_PWM1->MR1 = 1000; LPC_PWM1->LER = 2; wait(10);                 /* 100 % */
  LPC_PWM1->TCR = 0; LPC_PINCON->PINSEL4 &= ~3u; LPC_GPIO2->FIOCLR = 1u; LPC_GPIO0->FIOCLR = 3u;
  steps(512, 20, 1); wait(11);                                       /* 512 half steps, 2 ms apart: 45 degrees */
  steps(512, 20, -1); wait(12);                                      /* back */
  steps(200, 5, 1); wait(13);                                        /* 0.5 ms apart from standstill: too fast */
  coils(0); dly(500); for (int i = 0; i < 8; i++) { static const uint8_t bad[4] = { 1, 4, 2, 8 }; coils(bad[i & 3]); dly(50); } wait(14);   /* A, C, B, D */
  coils(0); LPC_GPIO0->FIOSET = 1u << 5; wait(15);                   /* vibration motor on */
  LPC_GPIO0->FIOCLR = 1u << 5; wait(16);
  for (;;) { }
}
