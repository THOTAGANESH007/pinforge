#include "stm32f1.h"
/* DMA1 (RM0008 chapter 13) and the USART additions (27.3-27.6: idle line, mute mode, LIN break, CTS / RTS, DMA). 8 MHz. */
volatile uint32_t res[48];
volatile uint32_t src[8] = {1, 2, 3, 4, 5, 6, 7, 8}, dst[8];
volatile uint8_t bytes[4] = {0x81, 0x82, 0x83, 0x84};
volatile uint32_t wide[4];
volatile uint16_t adcbuf[6];
volatile uint32_t pattern[4] = {1u << 0, 1u << 1, 1u << 2, 1u << 3};
volatile uint8_t rxbuf[4];
volatile uint32_t idles, dmairq;
const char hello[] = "HELLO";
void USART1_IRQHandler(void) { if (USART1->SR & USART_SR_IDLE) { (void)USART1->DR; idles++; } }
void DMA1_Channel1_IRQHandler(void) { if (DMA1->ISR & DMA_ISR_HTIF1) { DMA1->IFCR = DMA_IFCR_CHTIF1; dmairq |= 1; } if (DMA1->ISR & DMA_ISR_TCIF1) { DMA1->IFCR = DMA_IFCR_CTCIF1; dmairq |= 2; } }
int main(void) {
  RCC->AHBENR |= RCC_AHBENR_DMA1EN; RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN; RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
  /* memory to memory, 32 bit */
  DMA1_Channel6->CPAR = (uint32_t)src; DMA1_Channel6->CMAR = (uint32_t)dst; DMA1_Channel6->CNDTR = 8;
  DMA1_Channel6->CCR = DMA_CCR_MEM2MEM | DMA_CCR_PINC | DMA_CCR_MINC | DMA_CCR_PSIZE_1 | DMA_CCR_MSIZE_1 | DMA_CCR_EN; res[31] = 1;
  while (!(DMA1->ISR & DMA_ISR_TCIF6)); res[31] = 2; res[0] = dst[0] + dst[7] * 100; res[1] = DMA1_Channel6->CNDTR;
  DMA1_Channel6->CNDTR = 3; res[2] = DMA1_Channel6->CNDTR;                                 /* EN = 1: ignored */
  DMA1_Channel6->CCR = 0; DMA1->IFCR = DMA_IFCR_CGIF6;
  /* 8-bit source to 32-bit destination: zero-extended */
  DMA1_Channel6->CPAR = (uint32_t)bytes; DMA1_Channel6->CMAR = (uint32_t)wide; DMA1_Channel6->CNDTR = 4;
  DMA1_Channel6->CCR = DMA_CCR_MEM2MEM | DMA_CCR_PINC | DMA_CCR_MINC | DMA_CCR_MSIZE_1 | DMA_CCR_EN; while (!(DMA1->ISR & DMA_ISR_TCIF6)); res[3] = wide[3];
  DMA1_Channel6->CCR = 0; DMA1->IFCR = DMA_IFCR_CGIF6;
  /* a transfer to an address where nothing answers: TEIF, the channel turns itself off */
  DMA1_Channel6->CPAR = (uint32_t)src; DMA1_Channel6->CMAR = 0x30000000; DMA1_Channel6->CNDTR = 2;
  DMA1_Channel6->CCR = DMA_CCR_MEM2MEM | DMA_CCR_EN; for (volatile int i = 0; i < 50; i++); res[4] = DMA1->ISR & (DMA_ISR_TEIF6 | DMA_ISR_GIF6); res[5] = DMA1_Channel6->CCR & DMA_CCR_EN;
  DMA1_Channel6->CCR = 0; DMA1->IFCR = DMA_IFCR_CGIF6;
  /* USART1 TX by DMA1 channel 4 */
  gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;
  DMA1_Channel4->CPAR = (uint32_t)&USART1->DR; DMA1_Channel4->CMAR = (uint32_t)hello; DMA1_Channel4->CNDTR = 5;
  DMA1_Channel4->CCR = DMA_CCR_DIR | DMA_CCR_MINC | DMA_CCR_EN; USART1->CR3 = USART_CR3_DMAT;
  while (!(DMA1->ISR & DMA_ISR_TCIF4)); while (!(USART1->SR & USART_SR_TC)); res[31] = 3;
  /* ADC1 scan of 3 channels into a circular buffer of 6 (DMA1 channel 1), half / full transfer interrupts */
  ADC1->CR2 = ADC_CR2_ADON; for (volatile int i = 0; i < 20; i++); ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL);
  ADC1->SQR1 = 2u << ADC_SQR1_L_Pos; ADC1->SQR3 = 0 | (1u << 5) | (2u << 10); ADC1->SMPR2 = 0x1FF; ADC1->CR1 = ADC_CR1_SCAN;
  DMA1_Channel1->CPAR = (uint32_t)&ADC1->DR; DMA1_Channel1->CMAR = (uint32_t)adcbuf; DMA1_Channel1->CNDTR = 6;
  DMA1_Channel1->CCR = DMA_CCR_MINC | DMA_CCR_PSIZE_0 | DMA_CCR_MSIZE_0 | DMA_CCR_CIRC | DMA_CCR_HTIE | DMA_CCR_TCIE | DMA_CCR_EN; NVIC_EnableIRQ(DMA1_Channel1_IRQn);
  ADC1->CR2 |= ADC_CR2_DMA | ADC_CR2_EXTTRIG | ADC_CR2_EXTSEL; ADC1->CR2 |= ADC_CR2_SWSTART; while (!(dmairq & 1)); res[6] = dmairq;
  ADC1->CR2 |= ADC_CR2_SWSTART; while (!(dmairq & 2)); res[7] = adcbuf[0] | (adcbuf[2] << 16); res[8] = adcbuf[3] | (adcbuf[5] << 16); res[9] = DMA1_Channel1->CNDTR;
  /* TIM2 update -> DMA1 channel 2 writes GPIOA->BSRR from a table: a pattern generator, one step per 100 us */
  for (int i = 0; i < 4; i++) gpio_cfg(GPIOA, i, GPIO_OUT_PP_2MHZ);
  DMA1_Channel2->CPAR = (uint32_t)&GPIOA->ODR; DMA1_Channel2->CMAR = (uint32_t)pattern; DMA1_Channel2->CNDTR = 4;
  DMA1_Channel2->CCR = DMA_CCR_DIR | DMA_CCR_MINC | DMA_CCR_CIRC | DMA_CCR_PSIZE_1 | DMA_CCR_MSIZE_1 | DMA_CCR_EN;
  TIM2->PSC = 7; TIM2->ARR = 99; TIM2->EGR = TIM_EGR_UG; TIM2->DIER = TIM_DIER_UDE; res[31] = 4; TIM2->CR1 = TIM_CR1_CEN;
  for (volatile int i = 0; i < 1000; i++); TIM2->CR1 = 0; res[31] = 5;
  /* USART: the idle line, then mute mode woken by an address mark (ADD = 5), then RX by DMA (channel 5) */
  USART1->CR3 = 0; USART1->CR1 |= USART_CR1_IDLEIE; NVIC_EnableIRQ(USART1_IRQn); res[31] = 6; while (!idles); res[10] = idles; res[31] = 7;
  USART1->CR1 &= ~USART_CR1_IDLEIE; USART1->CR2 = 5; USART1->CR1 |= USART_CR1_WAKE | USART_CR1_RWU; res[31] = 8;
  while (!(USART1->SR & USART_SR_RXNE)); res[11] = USART1->DR; res[12] = USART1->CR1 & USART_CR1_RWU; res[31] = 9;
  DMA1_Channel5->CPAR = (uint32_t)&USART1->DR; DMA1_Channel5->CMAR = (uint32_t)rxbuf; DMA1_Channel5->CNDTR = 4;
  DMA1_Channel5->CCR = DMA_CCR_MINC | DMA_CCR_EN; USART1->CR3 = USART_CR3_DMAR; res[31] = 10;
  while (!(DMA1->ISR & DMA_ISR_TCIF5)); res[13] = rxbuf[0] | (rxbuf[3] << 8); res[31] = 11;
  /* LIN break, then CTS flow control on PA11 */
  USART1->CR3 = 0; USART1->CR2 = USART_CR2_LINEN; res[31] = 12; while (!(USART1->SR & USART_SR_LBD)); res[14] = 1; USART1->SR = ~USART_SR_LBD; USART1->CR2 = 0;
  gpio_cfg(GPIOA, 11, GPIO_IN_FLOATING); USART1->CR3 = USART_CR3_CTSE; res[31] = 13; USART1->DR = 'C'; res[31] = 14;
  while (!(USART1->SR & USART_SR_TC)); res[15] = USART1->SR & USART_SR_CTS; res[31] = 99;
  for (;;);
}
