/* STM32F411RE chip test (tests/t_f411.js): clocks, flash wait states, GPIO, USART2, TIM2 (32 bits), TIM3 PWM, EXTI through SYSCFG, ADC with
   DMA, SPI1, I2C1, RTC with an alarm, DMA2 memory-to-memory, flash erase / program, the FPU in interrupts. Results in res[]; res[31] = step.
   -DBADLAT: switches to 100 MHz with too few flash wait states; -DNOBYP: HSE without bypass; -DNOSYSCFG: EXTICR written without the SYSCFG clock. */
#include "stm32f4xx.h"
volatile uint32_t res[32];
volatile uint16_t adcbuf[3];
volatile uint32_t ticks, exti_n, alarm_n, dma_tc, fp_irq;
volatile float fpv = 1.0f;
void SysTick_Handler(void) { ticks++; fpv = fpv * 1.5f; fp_irq++; }
void EXTI15_10_IRQHandler(void) { if (EXTI->PR & (1u << 13)) { EXTI->PR = 1u << 13; exti_n++; } }
void RTC_Alarm_IRQHandler(void) { if (RTC->ISR & RTC_ISR_ALRAF) { RTC->ISR &= ~RTC_ISR_ALRAF; alarm_n++; } EXTI->PR = 1u << 17; }
void DMA2_Stream0_IRQHandler(void) { if (DMA2->LISR & DMA_LISR_TCIF0) { DMA2->LIFCR = DMA_LIFCR_CTCIF0; dma_tc++; } }
static void delay(volatile uint32_t n) { while (n--) {} }
static void putc2(char c) { while (!(USART2->SR & USART_SR_TXE)) {} USART2->DR = c; }
static void puts2(const char *s) { while (*s) putc2(*s++); }
static const uint32_t src[8] = { 1, 2, 3, 4, 0x11223344, 0x55667788, 0x99AABBCC, 0xDDEEFF00 };
static uint32_t dst[8];
int main(void) {
    res[31] = 1;
    res[0] = RCC->CR; res[1] = RCC->PLLCFGR;
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN | RCC_AHB1ENR_GPIOBEN; __DSB(); res[2] = GPIOA->MODER; res[3] = GPIOB->PUPDR;
#ifdef NOBYP
    RCC->CR |= RCC_CR_HSEON; delay(50000); res[4] = RCC->CR; res[31] = 0xD0D0; for (;;) {}
#endif
    /* 100 MHz from the HSE bypass (8 MHz from the ST-LINK): VOS 1, 3 wait states, M 4, N 100, P 2; APB1 / 2 */
    RCC->CR |= RCC_CR_HSEBYP; RCC->CR |= RCC_CR_HSEON; while (!(RCC->CR & RCC_CR_HSERDY)) {}
    RCC->APB1ENR |= RCC_APB1ENR_PWREN; PWR->CR |= PWR_CR_VOS;
#ifndef BADLAT
    FLASH->ACR = FLASH_ACR_LATENCY_3WS | FLASH_ACR_PRFTEN | FLASH_ACR_ICEN | FLASH_ACR_DCEN;
#endif
    RCC->PLLCFGR = (4u << RCC_PLLCFGR_PLLM_Pos) | (100u << RCC_PLLCFGR_PLLN_Pos) | (0u << RCC_PLLCFGR_PLLP_Pos) | RCC_PLLCFGR_PLLSRC_HSE | (4u << RCC_PLLCFGR_PLLQ_Pos);
    RCC->CR |= RCC_CR_PLLON; while (!(RCC->CR & RCC_CR_PLLRDY)) {}
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2 | RCC_CFGR_SW_PLL; while ((RCC->CFGR & RCC_CFGR_SWS) != RCC_CFGR_SWS_PLL) {}
    res[4] = RCC->CFGR; res[5] = PWR->CSR & PWR_CSR_VOSRDY;
    SysTick_Config(100000);
    res[31] = 2;
    /* GPIO: PA5 output (LD2), BSRR, LCKR; USART2 on PA2 / PA3 (AF7) at 115200 with OVER8 */
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN | RCC_AHB1ENR_GPIOBEN | RCC_AHB1ENR_GPIOCEN | RCC_AHB1ENR_DMA2EN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN | RCC_APB1ENR_TIM2EN | RCC_APB1ENR_TIM3EN | RCC_APB1ENR_I2C1EN;
#ifndef NOSYSCFG
    RCC->APB2ENR |= RCC_APB2ENR_SYSCFGEN;
#endif
    RCC->APB2ENR |= RCC_APB2ENR_ADC1EN | RCC_APB2ENR_SPI1EN;
    gpio_mode(GPIOA, 5, GPIO_OUT); GPIOA->BSRR = 1u << 5; res[6] = GPIOA->IDR & (1u << 5); GPIOA->BSRR = 1u << 21; res[7] = GPIOA->IDR & (1u << 5);
    gpio_af(GPIOA, 2, 7); gpio_af(GPIOA, 3, 7);
    USART2->CR1 = USART_CR1_OVER8; USART2->BRR = ((50000000u * 2 / 115200u) & ~0xFu) | (((50000000u * 2 / 115200u) & 0xFu) >> 1);
    USART2->CR1 |= USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;
    puts2("Hello F411\r\n");
    res[31] = 3;
    /* TIM3 CH1 PWM on PA6 (AF2): 1 kHz, 25 %; TIM2 32 bits */
    gpio_af(GPIOA, 6, 2);
    TIM3->PSC = 100 - 1; TIM3->ARR = 1000 - 1; TIM3->CCR1 = 250;
    TIM3->CCMR1 = (6u << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE; TIM3->CCER = TIM_CCER_CC1E; TIM3->EGR = TIM_EGR_UG; TIM3->CR1 = TIM_CR1_CEN;
    TIM2->ARR = 0xFFFFFFFFu; TIM2->CNT = 0xFFFFFFF0u; TIM2->CR1 = TIM_CR1_CEN; delay(10); res[8] = TIM2->CNT; res[9] = TIM2->SR & TIM_SR_UIF;
    /* EXTI13 on PC13 (B1) */
    gpio_mode(GPIOC, 13, GPIO_IN);
    SYSCFG->EXTICR[3] = SYSCFG_EXTICR4_EXTI13_PC; EXTI->IMR |= 1u << 13; EXTI->FTSR |= 1u << 13; NVIC_EnableIRQ(EXTI15_10_IRQn);
    res[10] = SYSCFG->EXTICR[3];
    res[31] = 4;
    /* ADC1: PA0, PA1, PA4 analog; scan + continuous + DMA circular */
    gpio_mode(GPIOA, 0, GPIO_AN); gpio_mode(GPIOA, 1, GPIO_AN); gpio_mode(GPIOA, 4, GPIO_AN);
    ADC->CCR = ADC_CCR_ADCPRE_0 | ADC_CCR_TSVREFE;
    ADC1->SQR1 = (2u << ADC_SQR1_L_Pos); ADC1->SQR3 = 0 | (1u << 5) | (4u << 10);
    ADC1->SMPR2 = 7u | (7u << 3) | (7u << 12);
    ADC1->CR1 = ADC_CR1_SCAN; ADC1->CR2 = ADC_CR2_ADON | ADC_CR2_CONT | ADC_CR2_DMA | ADC_CR2_DDS;
    DMA2_Stream0->PAR = (uint32_t)&ADC1->DR; DMA2_Stream0->M0AR = (uint32_t)adcbuf; DMA2_Stream0->NDTR = 3;
    DMA2_Stream0->CR = DMA_SxCR_MINC | DMA_SxCR_CIRC | (1u << DMA_SxCR_PSIZE_Pos) | (1u << DMA_SxCR_MSIZE_Pos) | DMA_SxCR_TCIE | DMA_SxCR_EN;
    NVIC_EnableIRQ(DMA2_Stream0_IRQn);
    delay(500); ADC1->CR2 |= ADC_CR2_SWSTART; delay(100000);
    res[11] = adcbuf[0]; res[12] = adcbuf[1]; res[13] = adcbuf[2]; res[14] = dma_tc > 10;
    ADC1->CR2 = 0; DMA2_Stream0->CR = 0; while (DMA2_Stream0->CR & DMA_SxCR_EN) {}
    /* the temperature sensor (channel 18), one conversion, 480 cycles */
    ADC1->SQR1 = 0; ADC1->SQR3 = 18; ADC1->SMPR1 = 7u << 24; ADC1->CR1 = 0; ADC1->CR2 = ADC_CR2_ADON; delay(500);
    ADC1->CR2 |= ADC_CR2_SWSTART; while (!(ADC1->SR & ADC_SR_EOC)) {} res[15] = ADC1->DR;
    res[16] = *(volatile uint16_t *)0x1FFF7A2C;
    res[31] = 5;
    /* SPI1 master on PA5 / PA6 / PA7 (AF5) after TIM3 let go of PA6: send 0xA5 */
    gpio_af(GPIOA, 5, 5); gpio_af(GPIOA, 6, 5); gpio_af(GPIOA, 7, 5);
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (3u << SPI_CR1_BR_Pos) | SPI_CR1_SPE;
    SPI1->DR = 0xA5; while (!(SPI1->SR & SPI_SR_RXNE)) {} res[17] = SPI1->DR;
    /* I2C1 on PB8 / PB9 (AF4, open drain): one byte to 0x50 */
    GPIOB->OTYPER |= (1u << 8) | (1u << 9); gpio_af(GPIOB, 8, 4); gpio_af(GPIOB, 9, 4);
    I2C1->CR2 = 50; I2C1->CCR = 250; I2C1->TRISE = 51; I2C1->CR1 = I2C_CR1_PE;
    I2C1->CR1 |= I2C_CR1_START; while (!(I2C1->SR1 & I2C_SR1_SB)) {}
    I2C1->DR = 0x50 << 1; while (!(I2C1->SR1 & (I2C_SR1_ADDR | I2C_SR1_AF))) {}
    res[18] = I2C1->SR1; (void)I2C1->SR2;
    I2C1->DR = 0x42; while (!(I2C1->SR1 & I2C_SR1_BTF)) {} I2C1->CR1 |= I2C_CR1_STOP;
    res[31] = 6;
    /* DMA2 stream 1 memory-to-memory, 8 words */
    DMA2_Stream1->PAR = (uint32_t)src; DMA2_Stream1->M0AR = (uint32_t)dst; DMA2_Stream1->NDTR = 8;
    DMA2_Stream1->FCR = DMA_SxFCR_DMDIS;
    DMA2_Stream1->CR = (2u << DMA_SxCR_DIR_Pos) | DMA_SxCR_PINC | DMA_SxCR_MINC | (2u << DMA_SxCR_PSIZE_Pos) | (2u << DMA_SxCR_MSIZE_Pos) | DMA_SxCR_EN;
    while (!(DMA2->LISR & DMA_LISR_TCIF1)) {}
    res[19] = dst[0] + dst[3]; res[20] = dst[7];
    /* the FPU: SysTick multiplies a float while the main code computes */
    float s = 0; for (int i = 1; i <= 2000; i++) s += 1.0f / (float)i;
    res[21] = (uint32_t)(s * 1e5f); res[22] = fp_irq > 0;
    /* flash: erase sector 7, program a word */
    FLASH->KEYR = 0x45670123; FLASH->KEYR = 0xCDEF89AB;
    FLASH->CR = FLASH_CR_PSIZE_1 | FLASH_CR_SER | (7u << FLASH_CR_SNB_Pos); FLASH->CR |= FLASH_CR_STRT; while (FLASH->SR & FLASH_SR_BSY) {}
    FLASH->CR = FLASH_CR_PSIZE_1 | FLASH_CR_PG; *(volatile uint32_t *)0x08060000 = 0x12345678; while (FLASH->SR & FLASH_SR_BSY) {}
    FLASH->CR = FLASH_CR_LOCK; res[23] = *(volatile uint32_t *)0x08060000; res[24] = *(volatile uint32_t *)0x08060004;
    res[31] = 7;
    /* RTC from the LSE: 12:34:56, alarm A at second 58 through EXTI17 */
    PWR->CR |= PWR_CR_DBP;
    RCC->BDCR |= RCC_BDCR_LSEON; while (!(RCC->BDCR & RCC_BDCR_LSERDY)) {}
    RCC->BDCR |= RCC_BDCR_RTCSEL_0 | RCC_BDCR_RTCEN;
    RTC->WPR = 0xCA; RTC->WPR = 0x53;
    RTC->ISR |= RTC_ISR_INIT; while (!(RTC->ISR & RTC_ISR_INITF)) {}
    RTC->TR = 0x123456; RTC->DR = 0x267223;   /* 2026-12-23, Wednesday (WDU 3) */
    RTC->ISR &= ~RTC_ISR_INIT;
    RTC->ALRMAR = RTC_ALRMAR_MSK4 | RTC_ALRMAR_MSK3 | RTC_ALRMAR_MSK2 | 0x58;
    RTC->CR |= RTC_CR_ALRAIE | RTC_CR_ALRAE;
    EXTI->IMR |= 1u << 17; EXTI->RTSR |= 1u << 17; NVIC_EnableIRQ(RTC_Alarm_IRQn);
    RTC->BKP0R = 0xCAFE;
    uint32_t t0 = RTC->TR; while (RTC->TR == t0) {}
    res[25] = RTC->TR; res[26] = RTC->DR;
    while (!alarm_n) {}
    res[27] = RTC->TR; res[28] = alarm_n; res[29] = exti_n; res[30] = RTC->BKP0R;
    res[31] = 0xD0D0;
    for (;;) {}
}
