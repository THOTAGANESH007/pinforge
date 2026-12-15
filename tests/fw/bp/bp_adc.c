#include "stm32f1.h"
/* ADC1 / ADC2 (RM0008 chapter 11) at PCLK2 = 8 MHz, ADCPRE /2: ADCCLK 4 MHz. The test sets ch0 = 2000, ch1 = 1000 (low source resistance)
   and ch2 = 3000 behind 100 kOhm. res[31] = stage. */
volatile uint32_t res[40];
volatile uint32_t eocs;
void ADC1_2_IRQHandler(void) { if (ADC1->SR & ADC_SR_EOC) { res[30] = ADC1->DR; eocs++; } }
static void delay(int n) { for (volatile int i = 0; i < n; i++); }
static uint32_t conv(void) { ADC1->CR2 |= ADC_CR2_SWSTART; while (!(ADC1->SR & ADC_SR_EOC)); return ADC1->DR; }
int main(void) {
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_ADC1EN | RCC_APB2ENR_ADC2EN; RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
  gpio_cfg(GPIOA, 0, GPIO_ANALOG); gpio_cfg(GPIOA, 1, GPIO_ANALOG); gpio_cfg(GPIOA, 2, GPIO_ANALOG);
  ADC1->CR2 = ADC_CR2_ADON; delay(10);                                         /* wake up (tSTAB) */
  ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL); res[0] = 1;
  ADC1->SQR3 = 0; ADC1->CR2 |= ADC_CR2_SWSTART; delay(100);                    /* EXTTRIG = 0: SWSTART does nothing */
  res[1] = ADC1->SR & ADC_SR_EOC; res[2] = ADC1->CR2 & ADC_CR2_SWSTART;
  res[31] = 1; ADC1->CR2 |= ADC_CR2_ADON;                                      /* ADON again: a conversion */
  while (!(ADC1->SR & ADC_SR_EOC)); res[31] = 2; res[3] = ADC1->DR; res[4] = ADC1->SR & ADC_SR_EOC;
  ADC1->CR2 |= ADC_CR2_EXTTRIG | ADC_CR2_EXTSEL; ADC1->SQR3 = 1; res[5] = conv();
  ADC1->SQR3 = 2; ADC1->SMPR2 = 0; res[6] = conv();                            /* 100 kOhm, 1.5 cycles: the capacitor does not charge fully */
  ADC1->SMPR2 = 7u << ADC_SMPR2_SMP2_Pos; res[7] = conv();                     /* 239.5 cycles: right */
  ADC1->SQR1 = 2u << ADC_SQR1_L_Pos; ADC1->SQR3 = 0 | (1u << 5) | (2u << 10); ADC1->SMPR2 = 0x1FF; ADC1->CR1 = ADC_CR1_SCAN;
  ADC1->SR = 0; res[31] = 3; ADC1->CR2 |= ADC_CR2_SWSTART; while (!(ADC1->SR & ADC_SR_EOC)); res[31] = 4; res[8] = ADC1->DR;
  ADC1->CR1 = 0; ADC1->SQR1 = 0; ADC1->JSQR = 1u << ADC_JSQR_JSQ4_Pos; ADC1->JOFR1 = 3000;
  ADC1->CR2 |= ADC_CR2_JEXTTRIG | ADC_CR2_JEXTSEL; ADC1->CR2 |= ADC_CR2_JSWSTART; while (!(ADC1->SR & ADC_SR_JEOC)); res[9] = ADC1->JDR1;
  ADC1->CR2 |= ADC_CR2_ALIGN; ADC1->SQR3 = 1; ADC1->SR = 0; res[10] = conv();   /* SR = 0: EOC is also set at the end of the injected group */ ADC1->CR2 &= ~ADC_CR2_ALIGN;
  ADC1->HTR = 1000; ADC1->LTR = 0; ADC1->CR1 = ADC_CR1_AWDEN | ADC_CR1_AWDSGL; ADC1->SQR3 = 0; ADC1->SR = 0; conv(); res[11] = ADC1->SR & ADC_SR_AWD;
  ADC1->SQR3 = 1; ADC1->SR = 0; conv(); res[19] = ADC1->SR & ADC_SR_AWD;      /* channel 1 is not watched */
  ADC1->CR1 = 0; ADC1->CR2 |= ADC_CR2_TSVREFE; ADC1->SMPR1 = (7u << ADC_SMPR1_SMP16_Pos) | (7u << ADC_SMPR1_SMP17_Pos); delay(20);
  ADC1->SQR3 = 16; res[12] = conv(); ADC1->SQR3 = 17; res[13] = conv();
  ADC2->CR2 = ADC_CR2_ADON; delay(10); ADC2->SQR3 = 0; ADC2->SMPR2 = 7; ADC2->CR2 |= ADC_CR2_ADON; while (!(ADC2->SR & ADC_SR_EOC)); res[14] = ADC2->DR;   /* not calibrated */
  /* TIM3 update (TRGO) starts a conversion every 1 ms (EXTSEL = 100) */
  TIM3->PSC = 7; TIM3->ARR = 999; TIM3->EGR = TIM_EGR_UG; TIM3->CR2 = 2u << TIM_CR2_MMS_Pos; ADC1->SQR3 = 0;
  ADC1->CR2 = (ADC1->CR2 & ~ADC_CR2_EXTSEL) | (4u << ADC_CR2_EXTSEL_Pos) | ADC_CR2_EXTTRIG; ADC1->CR1 = ADC_CR1_EOCIE; NVIC_EnableIRQ(ADC1_2_IRQn);
  eocs = 0; res[31] = 5; TIM3->CR1 = TIM_CR1_CEN; while (eocs < 5); res[31] = 6; TIM3->CR1 = 0;
  /* continuous mode: back-to-back conversions, 252 ADC clocks = 63 us each */
  ADC1->CR2 = (ADC1->CR2 & ~(ADC_CR2_EXTSEL | ADC_CR2_EXTTRIG)) | ADC_CR2_CONT; ADC1->SMPR2 = 7; eocs = 0; res[31] = 7; ADC1->CR2 |= ADC_CR2_ADON;
  while (eocs < 10); res[31] = 8; ADC1->CR2 &= ~ADC_CR2_CONT;
  /* auto-injection (JAUTO) + CONT: regular, injected, regular, injected... for ever (RM0008 11.3.8) */
  delay(10); ADC1->JSQR = 2u << ADC_JSQR_JSQ4_Pos; ADC1->JOFR1 = 0; ADC1->SR = 0;
  ADC1->CR1 = ADC_CR1_EOCIE | ADC_CR1_JAUTO; eocs = 0; res[31] = 9; ADC1->CR2 |= ADC_CR2_CONT; ADC1->CR2 |= ADC_CR2_ADON;
  for (res[16] = 0; res[16] < 5; res[16]++) { while (!(ADC1->SR & ADC_SR_JEOC)); ADC1->SR = ~ADC_SR_JEOC; }
  res[15] = eocs; ADC1->CR2 &= ~ADC_CR2_CONT; ADC1->CR1 = ADC_CR1_EOCIE;
  res[31] = 99;
  for (;;);
}
