#include "stm32f1.h"
/* Parts group 9, GPIO and analog parts on the Blue Pill (8 MHz HSI). The test reads res[] while it changes the parts.
   Keypad 4x3: rows R1-R4 on PA8-PA11 (one driven low at a time), columns C1-C3 on PB12-PB14 (pull-ups): res[0] = key index + 1 (0 = none).
   ADC1 (239.5 cycles): res[1] PA0 joystick VRx, res[2] PA1 VRy, res[3] PA2 LM35, res[4] PA3 Sharp Vo, res[5] PA4 FSR divider; res[6] = joystick SW (PB15, pull-up).
   Traffic lights: G PB5, Y PB8, R PB9, the cycle green 200 ms, yellow 100 ms, red 200 ms; res[8] = phase (0 G, 1 Y, 2 R).
   TM1637 on PB10 (CLK) and PB11 (DIO), both open-drain (the module pulls up), 5 us half periods: "12:34" at brightness 7, then the count of
   100 ms ticks; res[7] = ACKs missing. With -DPUSHPULL the DIO pin is push-pull (it fights the ACK); with -DFAST there are no delays. */
volatile uint32_t res[16];
static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void us(uint32_t n) {
#ifndef FAST
  uint16_t t = (uint16_t)TIM2->CNT; while ((uint16_t)((uint16_t)TIM2->CNT - t) < n) { }
#else
  (void)n;
#endif
}
#define CLK_H() (GPIOB->BSRR = 1u << 10)
#define CLK_L() (GPIOB->BRR = 1u << 10)
#define DIO_H() (GPIOB->BSRR = 1u << 11)
#define DIO_L() (GPIOB->BRR = 1u << 11)
static void tm_start(void) { DIO_H(); CLK_H(); us(5); DIO_L(); us(5); CLK_L(); us(5); }
static void tm_stop(void) { CLK_L(); DIO_L(); us(5); CLK_H(); us(5); DIO_H(); us(5); }
static void tm_byte(uint8_t b) {
  for (int i = 0; i < 8; i++) { CLK_L(); if (b & 1) DIO_H(); else DIO_L(); b >>= 1; us(5); CLK_H(); us(5); }
  CLK_L(); DIO_H(); us(5);                       /* release DIO: the TM1637 pulls it low for the ACK */
  CLK_H(); us(2); if (GPIOB->IDR & (1u << 11)) res[7]++; us(3);
  CLK_L(); us(5);
}
static const uint8_t SEGS[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F};
static void tm_show(const uint8_t d[4]) {
  tm_start(); tm_byte(0x40); tm_stop();
  tm_start(); tm_byte(0xC0); for (int i = 0; i < 4; i++) tm_byte(d[i]); tm_stop();
  tm_start(); tm_byte(0x8F); tm_stop();
}
static uint32_t adc(int ch) { ADC1->SQR3 = ch; ADC1->CR2 |= ADC_CR2_SWSTART; while (!(ADC1->SR & ADC_SR_EOC)) { } return ADC1->DR; }
int main(void) {
#ifdef FAST
  RCC->CR |= RCC_CR_HSEON; while (!(RCC->CR & RCC_CR_HSERDY)) { }                 /* 72 MHz: plain GPIO writes are about 14 ns apart */
  FLASH->ACR = 2 | FLASH_ACR_PRFTBE; RCC->CFGR = RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9 | RCC_CFGR_PPRE1_DIV2 | RCC_CFGR_ADCPRE_DIV6;
  RCC->CR |= RCC_CR_PLLON; while (!(RCC->CR & RCC_CR_PLLRDY)) { } RCC->CFGR |= RCC_CFGR_SW_PLL; while ((RCC->CFGR & RCC_CFGR_SWS) != RCC_CFGR_SWS_PLL) { }
#endif
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_ADC1EN; RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
  TIM2->PSC = 7; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;          /* 1 MHz */
  SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
  for (int r = 8; r <= 11; r++) gpio_cfg(GPIOA, r, GPIO_OUT_PP_2MHZ);
  GPIOA->BSRR = 0xF00;
  GPIOB->BSRR = (7u << 12) | (1u << 15);                       /* pull-ups on the columns and SW */
  for (int c = 12; c <= 15; c++) gpio_cfg(GPIOB, c, GPIO_IN_PULL);
  gpio_cfg(GPIOB, 5, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 8, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 9, GPIO_OUT_PP_2MHZ);
  GPIOB->BSRR = (1u << 10) | (1u << 11);
  gpio_cfg(GPIOB, 10, 0x7u);
#ifdef PUSHPULL
  gpio_cfg(GPIOB, 11, GPIO_OUT_PP_50MHZ);
#else
  gpio_cfg(GPIOB, 11, 0x7u);
#endif
  for (int a = 0; a <= 4; a++) gpio_cfg(GPIOA, a, GPIO_ANALOG);
  ADC1->SMPR2 = 0x3FFFFFFF; ADC1->CR2 = ADC_CR2_ADON; for (volatile int i = 0; i < 100; i++) { }
  ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL) { } ADC1->CR2 |= ADC_CR2_EXTTRIG | ADC_CR2_EXTSEL;
  const uint8_t hello[4] = {SEGS[1], SEGS[2] | 0x80, SEGS[3], SEGS[4]};
  tm_show(hello); res[9] = 1;
  uint32_t last = 0, n = 0;
  for (;;) {
    uint32_t key = 0;
    for (int r = 0; r < 4 && !key; r++) {
      GPIOA->BSRR = 0xF00; GPIOA->BRR = 1u << (8 + r); us(10);
      uint32_t cols = (~GPIOB->IDR >> 12) & 7;
      for (int c = 0; c < 3; c++) if (cols & (1u << c)) { key = r * 3 + c + 1; break; }
    }
    GPIOA->BSRR = 0xF00; res[0] = key;
    for (int ch = 0; ch <= 4; ch++) res[1 + ch] = adc(ch);
    res[6] = (GPIOB->IDR >> 15) & 1;
    uint32_t t = ms % 500, ph = t < 200 ? 0 : t < 300 ? 1 : 2; res[8] = ph;
    GPIOB->BSRR = (ph == 0 ? 1u << 5 : 1u << 21) | (ph == 1 ? 1u << 8 : 1u << 24) | (ph == 2 ? 1u << 9 : 1u << 25);
    if (ms - last >= 100 && ms > 600) { last = ms; n++; uint8_t d[4] = {SEGS[(n / 1000) % 10], SEGS[(n / 100) % 10] | ((n & 1) ? 0x80 : 0), SEGS[(n / 10) % 10], SEGS[n % 10]}; tm_show(d); res[10] = n; }
    res[15]++;
  }
}
