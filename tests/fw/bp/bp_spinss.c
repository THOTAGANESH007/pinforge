#include "stm32f1.h"
/* SPI1 with hardware NSS output (SSM = 0, SSOE = 1, PA4 alternate function) as the chip select of a MAX7219 (RM0008 25.3.1):
   NSS goes low while SPE = 1 and high again only when SPE is cleared, not after every frame. */
volatile uint32_t res[32];
static void word(uint16_t w) { SPI1->DR = w; while (!(SPI1->SR & SPI_SR_RXNE)); (void)SPI1->DR; while (SPI1->SR & SPI_SR_BSY); }
static void spe(int on) { if (on) SPI1->CR1 |= SPI_CR1_SPE; else SPI1->CR1 &= ~SPI_CR1_SPE; }
static void dly(volatile int n) { while (n--); }
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_SPI1EN;
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);
    gpio_cfg(GPIOA, 4, GPIO_AF_PP_50MHZ);                   /* NSS driven by SPI1 */
    SPI1->CR2 = SPI_CR2_SSOE;
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_DFF | (2u << SPI_CR1_BR_Pos);
    /* 1: one SPE pulse per word: every word is latched */
    spe(1); word(0x0C01); spe(0);                           /* leave shutdown */
    spe(1); word(0x0B07); spe(0);                           /* scan limit 7 */
    spe(1); word(0x0105); spe(0);                           /* digit 0 = 5 */
    res[31] = 0xA1; dly(2000);
    /* 2: three words with SPE kept on: NSS stays low, nothing is latched yet */
    spe(1); word(0x0201); word(0x0302); word(0x0403);
    res[31] = 0xA2; dly(2000);
    /* 3: SPE off: NSS rises, the MAX7219 latches the last 16 bits it shifted in (digit 3 = 3) */
    spe(0);
    res[31] = 0xA3; dly(2000);
    res[31] = 0xA4;
    for (;;);
}
