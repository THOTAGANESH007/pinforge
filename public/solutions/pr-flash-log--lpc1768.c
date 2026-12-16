#include <stdint.h>
#include "lpc17xx.h"

/* A W25Q32 SPI flash on SSP0: SCK0 P0.15, MISO0 P0.17, MOSI0 P0.18, CS P0.16 (a GPIO pin, active low). SPI mode 0, 500 kHz.
   UART0 (P0.2) at 9600 baud. CCLK = 4 MHz, PCLK = 1 MHz. The SPI functions below are done: the flash part is yours. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void puthex(uint8_t v) { const char *h = "0123456789ABCDEF"; putc_(h[v >> 4]); putc_(h[v & 15]); }

static void cs_low(void)  { LPC_GPIO0->FIOCLR = 1u << 16; }
static void cs_high(void) { while (LPC_SSP0->SR & SSP_SR_BSY) { } LPC_GPIO0->FIOSET = 1u << 16; }   /* only after the last bit is out */
static uint8_t spi(uint8_t b) {                  /* send one byte, return the byte that came back */
    LPC_SSP0->DR = b;
    while (!(LPC_SSP0->SR & SSP_SR_RNE)) { }
    return LPC_SSP0->DR;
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
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* TXD0, RXD0 */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_GPIO0->FIOSET = 1u << 16; LPC_GPIO0->FIODIR |= 1u << 16;               /* CS high */
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(3u << 30)) | (2u << 30);    /* P0.15 = SCK0 */
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(0xFu << 2)) | (2u << 2) | (2u << 4);   /* P0.17 = MISO0, P0.18 = MOSI0 */
    LPC_SC->PCONP |= PCONP_PCSSP0;
    LPC_SSP0->CR0 = 7;                          /* 8-bit frames, SPI mode 0 */
    LPC_SSP0->CPSR = 2;                         /* PCLK 1 MHz / 2 = 500 kHz */
    LPC_SSP0->CR1 = SSP_CR1_SSE;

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
