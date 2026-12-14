#include <stdint.h>
#include "stm32f1.h"

/* SPI1 drives a 74HC595 shift register with 8 LEDs on Q0-Q7: a lit LED sweeps back and forth.
   Wiring: PA5 SPI1_SCK -> SRCLK, PA7 SPI1_MOSI -> SER, PA4 (plain GPIO) -> RCLK. OE to GND, SRCLR to 3V3.
   One frame = one byte. RCLK must be pulsed only AFTER the frame has been clocked out completely, otherwise the byte is cut:
   RXNE = 1 means the last bit is in (every frame sent also receives one), then BSY = 0. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void spi_send(uint8_t b) {
    SPI1->DR = b;
    while (!(SPI1->SR & SPI_SR_RXNE)) ;         /* all 8 bits are out */
    (void)SPI1->DR;                             /* read the received frame: no overrun (OVR) on the next one */
    while (SPI1->SR & SPI_SR_BSY) ;
    GPIOA->BSRR = 1u << 4;                      /* RCLK rising edge: copy the shift register to the outputs */
    GPIOA->BRR = 1u << 4;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_SPI1EN;
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ);       /* SCK  */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);       /* MOSI */
    gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);       /* RCLK (GPIO) */
    /* master, software NSS (SSM = 1, SSI = 1: PA4 stays a plain GPIO), SCK = PCLK2 / 8 = 1 MHz, SPI mode 0, 8-bit frames */
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (2u << SPI_CR1_BR_Pos) | SPI_CR1_SPE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    int pos = 0, dir = 1; uint32_t next = 80;
    for (;;) {
        if (ms >= next) {
            next += 80;
            spi_send((uint8_t)(1u << pos));
            if (pos == 7) dir = -1; else if (pos == 0) dir = 1;
            pos += dir;
        }
    }
}
