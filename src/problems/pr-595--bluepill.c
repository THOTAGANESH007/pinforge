#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): a binary counter on a 74HC595: SPI1 (SCK PA5, MOSI PA7), RCLK on PA4, +1 every 100 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_SPI1EN;
    gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);        /* RCLK, low */
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (2u << 3);   /* master, mode 0, MSB first, 8 MHz / 8 */
    SPI1->CR1 |= SPI_CR1_SPE;
    uint8_t n = 0;
    uint32_t next = 0;
    for (;;) {
        if (ms >= next) {
            next += 100;
            while (!(SPI1->SR & SPI_SR_TXE)) { }
            SPI1->DR = n++;
            while (SPI1->SR & SPI_SR_BSY) { }    /* the last bit is out */
            (void)SPI1->DR;
            GPIOA->BSRR = 1u << 4; GPIOA->BRR = 1u << 4;   /* RCLK pulse: copy to the outputs */
        }
    }
}
