#include <stdint.h>
#include "stm32f1.h"

/* A W25Q32 SPI flash on SPI1: SCK PA5, MISO PA6, MOSI PA7, CS PA4 (a GPIO pin, active low). SPI mode 0, 1 MHz.
   USART1 (PA9) at 115200 baud. 8 MHz HSI. The SPI functions below are done: the flash part is yours. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void puthex(uint8_t v) { const char *h = "0123456789ABCDEF"; putc_(h[v >> 4]); putc_(h[v & 15]); }

static void cs_low(void)  { GPIOA->BRR = 1u << 4; }
static void cs_high(void) { while (SPI1->SR & SPI_SR_BSY) { } GPIOA->BSRR = 1u << 4; }   /* only after the last bit is out */
static uint8_t spi(uint8_t b) {                  /* send one byte, return the byte that came back */
    while (!(SPI1->SR & SPI_SR_TXE)) { }
    SPI1->DR = b;
    while (!(SPI1->SR & SPI_SR_RXNE)) { }
    return SPI1->DR;
}

#define SECTOR 0x001000u
static void cmd(uint8_t c) { cs_low(); spi(c); cs_high(); }          /* a one-byte command: its own CS pulse */
static void cmd_addr(uint8_t c, uint32_t a) { spi(c); spi(a >> 16); spi(a >> 8); spi(a); }
static int wait_ready(uint32_t max_ms) {         /* Read Status Register-1 (05h) until BUSY (bit 0) is 0 */
    uint32_t t = ms;
    cs_low(); spi(0x05);
    while (spi(0xFF) & 1) if (ms - t > max_ms) { cs_high(); return -1; }
    cs_high(); return 0;
}
static void read_id(uint8_t id[3]) { cs_low(); spi(0x9F); for (int i = 0; i < 3; i++) id[i] = spi(0xFF); cs_high(); }
static int erase_sector(uint32_t a) {            /* every bit of the 4 KB sector back to 1 */
    cmd(0x06);                                   /* Write Enable: WEL clears itself after each erase or program */
    cs_low(); cmd_addr(0x20, a); cs_high();      /* the erase starts when CS goes high */
    return wait_ready(500);                      /* 45 ms typical, 400 ms at most */
}
static int program(uint32_t a, const uint8_t *d, int n) {   /* n bytes inside one 256-byte page */
    cmd(0x06);
    cs_low(); cmd_addr(0x02, a); for (int i = 0; i < n; i++) spi(d[i]); cs_high();
    return wait_ready(10);
}
static void read_data(uint32_t a, uint8_t *d, int n) { cs_low(); cmd_addr(0x03, a); for (int i = 0; i < n; i++) d[i] = spi(0xFF); cs_high(); }

static const char REC[33] = "T=23.5C H=41% new record #00042!";   /* 32 bytes */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_SPI1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    GPIOA->BSRR = 1u << 4; gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);              /* CS high */
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ); /* SCK, MOSI; MISO PA6 is an input */
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (2u << 3);         /* master, mode 0, 8 bit, 8 MHz / 8 = 1 MHz */
    SPI1->CR1 |= SPI_CR1_SPE;

    uint8_t id[3], back[32];
    read_id(id);
    puts_("JEDEC "); puthex(id[0]); putc_(' '); puthex(id[1]); putc_(' '); puthex(id[2]); puts_("\r\n");
    if (erase_sector(SECTOR) || program(SECTOR, (const uint8_t *)REC, 32)) { puts_("flash busy too long\r\n"); for (;;) { } }
    read_data(SECTOR, back, 32);
    for (int i = 0; i < 32; i++) putc_(back[i]);
    puts_("\r\n");
    int same = 1;
    for (int i = 0; i < 32; i++) if (back[i] != (uint8_t)REC[i]) same = 0;
    puts_(same ? "verify ok\r\n" : "verify failed\r\n");
    for (;;) { }
}
