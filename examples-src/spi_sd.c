#include <stdint.h>
#include "stm32f1.h"

/* SPI2 talks to an SD / SDHC card: initialisation, capacity from the CSD, write block 100, read it back, compare. Results on USART1 (115200 baud).
   Wiring: PB13 SPI2_SCK -> CLK, PB15 SPI2_MOSI -> DI, PB14 SPI2_MISO <- DO, PB12 (GPIO) -> CS, card VCC on 3.3 V, GND.
   Start-up (SD Physical Layer Spec, SPI mode): SCK at most 400 kHz, CS low, CMD0 (CRC 0x95) -> 0x01, CMD8 (CRC 0x87) -> 0x01 + 00 00 01 AA,
   then CMD55 + ACMD41 (HCS = 1) until R1 = 0, CMD58 reads the OCR (bit 30 = CCS: block addressing for SDHC, byte addressing for SDSC).
   A reply comes after 1-8 bytes of 0xFF: the host keeps clocking 0xFF and waits for a byte with bit 7 = 0. */
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static void delay(volatile uint32_t n) { while (n--); }
#define CS_LOW()  (GPIOB->BRR = 1u << 12)
#define CS_HIGH() do { while (SPI2->SR & SPI_SR_BSY) ; GPIOB->BSRR = 1u << 12; } while (0)
#define SPI2_MODE (SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI)     /* master, software NSS, mode 0, 8-bit frames */

static uint8_t xfer(uint8_t b) {
    SPI2->DR = b;
    while (!(SPI2->SR & SPI_SR_RXNE)) ;
    return (uint8_t)SPI2->DR;
}
static void spi_speed(uint32_t br) {            /* BR must not change while a frame is going on (RM0008 25.5.1): wait, then switch with SPE off */
    while (SPI2->SR & SPI_SR_BSY) ;
    SPI2->CR1 = SPI2_MODE; SPI2->CR1 = SPI2_MODE | (br << SPI_CR1_BR_Pos) | SPI_CR1_SPE;
}
static uint8_t sd_cmd(uint8_t c, uint32_t arg, uint8_t crc) {    /* leaves CS low; returns R1 (0xFF = no answer) */
    xfer(0x40 | c); xfer(arg >> 24); xfer(arg >> 16); xfer(arg >> 8); xfer(arg); xfer(crc);
    uint8_t r = 0xFF;
    for (int i = 0; i < 8 && (r & 0x80); i++) r = xfer(0xFF);
    return r;
}
static void sd_end(void) { CS_HIGH(); xfer(0xFF); }              /* one more byte of clocks lets the card finish */
static int wait_busy(void) { for (uint32_t i = 0; i < 100000; i++) if (xfer(0xFF) == 0xFF) return 1; return 0; }
static int read_data(uint8_t *buf, int n) {                      /* wait for the token 0xFE, then n bytes + 2 CRC */
    int i; for (i = 0; i < 2000 && xfer(0xFF) != 0xFE; i++) ;
    if (i == 2000) return 0;
    for (i = 0; i < n; i++) buf[i] = xfer(0xFF);
    xfer(0xFF); xfer(0xFF);
    return 1;
}
static uint8_t blk[512], rd[512];

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_SPI2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);        /* USART1 TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOB, 13, GPIO_AF_PP_50MHZ);      /* SCK  */
    gpio_cfg(GPIOB, 15, GPIO_AF_PP_50MHZ);      /* MOSI */
    GPIOB->BSRR = 1u << 14; gpio_cfg(GPIOB, 14, GPIO_IN_PULL);     /* MISO, pulled up (the card's DO floats while it is not selected) */
    GPIOB->BSRR = 1u << 12; gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ); /* CS idles high */
    spi_speed(4);                               /* SCK = PCLK1 / 32 = 250 kHz for the start-up (limit 400 kHz) */
    puts_("SD card on SPI2\r\n");

    for (int i = 0; i < 10; i++) xfer(0xFF);    /* 80 clocks with CS high and DI high: the card wakes up */
    CS_LOW();
    uint8_t r = sd_cmd(0, 0, 0x95); sd_end();
    puts_("CMD0 -> "); putu(r); puts_(r == 1 ? " (idle)\r\n" : " FAILED\r\n");
    if (r != 1) for (;;) ;
    CS_LOW(); r = sd_cmd(8, 0x1AA, 0x87);
    uint8_t r7[4]; for (int i = 0; i < 4; i++) r7[i] = xfer(0xFF);
    sd_end();
    puts_("CMD8 -> "); putu(r); puts_(r7[2] == 1 && r7[3] == 0xAA ? " voltage ok\r\n" : " bad echo\r\n");
    int tries = 0;
    do { CS_LOW(); sd_cmd(55, 0, 0x01); sd_end(); CS_LOW(); r = sd_cmd(41, 0x40000000, 0x01); sd_end(); tries++; } while (r != 0 && tries < 1000);
    puts_("ACMD41 -> "); putu(r); puts_(" after "); putu(tries); puts_(" tries\r\n");
    if (r != 0) for (;;) ;
    CS_LOW(); sd_cmd(58, 0, 0x01);
    uint8_t ocr[4]; for (int i = 0; i < 4; i++) ocr[i] = xfer(0xFF);
    sd_end();
    int hc = (ocr[0] & 0x40) != 0;
    puts_(hc ? "card type: SDHC (block addressing)\r\n" : "card type: SDSC (byte addressing)\r\n");
    spi_speed(1);                               /* now faster: PCLK1 / 4 = 2 MHz */

    uint8_t csd[16];
    CS_LOW(); sd_cmd(9, 0, 0x01); read_data(csd, 16); sd_end();
    uint32_t mb;
    if ((csd[0] >> 6) == 1) mb = (((uint32_t)(csd[7] & 0x3F) << 16) | (csd[8] << 8) | csd[9]) + 1, mb /= 2;       /* (C_SIZE + 1) x 512 KB */
    else {
        uint32_t n = (csd[5] & 15) + ((csd[10] & 128) >> 7) + ((csd[9] & 3) << 1) + 2;
        uint32_t cs = (csd[8] >> 6) + ((uint32_t)csd[7] << 2) + ((uint32_t)(csd[6] & 3) << 10) + 1;
        mb = (cs << (n - 9)) / 2048;
    }
    puts_("capacity from the CSD: "); putu(mb); puts_(" MB\r\n");

    for (int i = 0; i < 512; i++) blk[i] = (uint8_t)(i * 7 + 3);
    const char *t = "PinForge SD block"; for (int i = 0; t[i]; i++) blk[i] = t[i];
    uint32_t addr = hc ? 100 : 100u * 512;
    CS_LOW(); r = sd_cmd(24, addr, 0x01);
    if (r == 0) {
        xfer(0xFF); xfer(0xFE);                 /* gap byte, then the start token */
        for (int i = 0; i < 512; i++) xfer(blk[i]);
        xfer(0xFF); xfer(0xFF);                 /* dummy CRC (not checked in SPI mode) */
        uint8_t resp = xfer(0xFF);
        puts_("write block 100: data response "); putu(resp & 0x1F); puts_((resp & 0x1F) == 5 ? " (accepted)" : " (rejected)");
        puts_(wait_busy() ? ", programmed\r\n" : ", still busy\r\n");
    }
    sd_end();
    CS_LOW(); r = sd_cmd(17, addr, 0x01);
    int ok = (r == 0) && read_data(rd, 512);
    sd_end();
    int same = ok; for (int i = 0; i < 512 && same; i++) if (rd[i] != blk[i]) same = 0;
    puts_("read block 100: "); puts_(same ? "512 bytes match, starts with \"" : "MISMATCH\r\n");
    if (same) { for (int i = 0; i < 17; i++) putc_(rd[i]); puts_("\"\r\n"); }
    for (;;) delay(100000);
}
