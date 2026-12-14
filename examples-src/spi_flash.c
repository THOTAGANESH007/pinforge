#include <stdint.h>
#include "stm32f1.h"

/* SPI1 (mode 0) talks to a W25Q32 flash: PA5 SCK -> CLK, PA6 MISO <- DO, PA7 MOSI -> DI, PA4 (plain GPIO) -> CS. Results on USART1 (115200 baud).
   The program reads the JEDEC ID, erases sector 0, programs a text into page 0 and reads it back. Rules of the real chip that this code follows:
   - CS stays low for the whole command and must go HIGH only after the last byte has left the shift register (BSY = 0);
   - Write Enable (06h) is a command of its own: CS pulse, then CS low again for the program / erase command;
   - the chip is BUSY after a program / erase: poll the status register (05h, bit 0) before the next command;
   - programming can only turn 1s into 0s: the sector is erased first (all bytes 0xFF);
   - after power-up the chip takes no write / erase command for a while (tPUW): the program waits 10 ms first.
   Every byte sent also receives a byte; the received byte is only valid in the read phase. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void puth(uint32_t v, int n) { while (n--) putc_("0123456789ABCDEF"[(v >> (4 * n)) & 15]); }

#define CS_LOW()  (GPIOA->BRR = 1u << 4)
#define CS_HIGH() do { while (SPI1->SR & SPI_SR_BSY) ; GPIOA->BSRR = 1u << 4; } while (0)
static uint8_t xfer(uint8_t b) { SPI1->DR = b; while (!(SPI1->SR & SPI_SR_RXNE)) ; return (uint8_t)SPI1->DR; }

static uint8_t status(void) { CS_LOW(); xfer(0x05); uint8_t s = xfer(0xFF); CS_HIGH(); return s; }
static void wait_ready(void) { while (status() & 1) ; }
static void write_enable(void) { CS_LOW(); xfer(0x06); CS_HIGH(); }
static void send_addr(uint32_t a) { xfer(a >> 16); xfer(a >> 8); xfer(a); }
static void sector_erase(uint32_t a) { write_enable(); CS_LOW(); xfer(0x20); send_addr(a); CS_HIGH(); wait_ready(); }
static void page_program(uint32_t a, const uint8_t *d, int n) { write_enable(); CS_LOW(); xfer(0x02); send_addr(a); while (n--) xfer(*d++); CS_HIGH(); wait_ready(); }
static void read_data(uint32_t a, uint8_t *d, int n) { CS_LOW(); xfer(0x03); send_addr(a); while (n--) *d++ = xfer(0xFF); CS_HIGH(); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_SPI1EN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);        /* USART1 TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ);       /* SCK  */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);       /* MOSI */
    gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);       /* MISO */
    GPIOA->BSRR = 1u << 4; gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);   /* CS idles high */
    /* master, software NSS, SCK = PCLK2 / 4 = 2 MHz, mode 0, 8-bit frames */
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (1u << SPI_CR1_BR_Pos) | SPI_CR1_SPE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    while (ms < 10) ;                           /* tPUW: the flash ignores write / erase commands until up to 10 ms after power-up */

    CS_LOW(); xfer(0x9F); uint8_t m = xfer(0xFF), t = xfer(0xFF), c = xfer(0xFF); CS_HIGH();
    puts_("JEDEC ID: "); puth(m, 2); puth(t, 2); puth(c, 2); puts_("\r\n");

    uint32_t t0 = ms; sector_erase(0); uint32_t dt = ms - t0;       /* measure first: printing waits for the UART and ms keeps counting */
    puts_("sector erase took "); putc_('0' + dt / 100 % 10); putc_('0' + dt / 10 % 10); putc_('0' + dt % 10); puts_(" ms\r\n");
    static const uint8_t msg[] = "Hello from SPI flash!";
    page_program(0, msg, sizeof msg);
    uint8_t buf[32]; read_data(0, buf, sizeof msg);
    puts_("read back: "); puts_((const char *)buf); puts_("\r\n");
    page_program(0, (const uint8_t *)"J", 1);                    /* 'H' (0x48) AND 'J' (0x4A) = 0x48: bits can only be cleared */
    read_data(0, buf, 5); buf[5] = 0;
    puts_("after programming 'J' over 'H': "); puts_((const char *)buf); puts_("\r\n");
    for (;;) ;
}
