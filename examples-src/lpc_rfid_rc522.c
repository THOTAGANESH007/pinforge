/* RFID reader on the LPC1768: an RC522 module (NXP MFRC522) on SSP1 reads the MIFARE Classic 1K card and key tag that come with it.
   Each time a tag is held over the reader the program prints its UID and how many times it has been tapped. The count is kept on the
   tag itself, in block 4 (sector 1): read the block, add 1, write it back. So the count stays with the tag, also after Stop / Run.
   One tag, step by step (ISO 14443-3 type A, then MIFARE Classic):
     REQA (26h, a 7-bit frame)   -> ATQA (2 bytes)            a tag is in the field
     anticollision (93 20)       -> UID (4 bytes) + BCC        its serial number; BCC = the 4 bytes XORed
     SELECT (93 70 UID BCC CRC)  -> SAK (08h = MIFARE Classic 1K) + CRC
     MFAuthent (key A of block 4's sector, factory key FF FF FF FF FF FF): the MFRC522 does the 3-pass authentication and switches encryption on
     READ block 4 (30 04 CRC)    -> 16 bytes + CRC
     WRITE block 4 (A0 04 CRC)   -> ACK (Ah, 4 bits), then the 16 bytes + CRC -> ACK
     HALT (50 00 CRC)            the tag stays quiet until it leaves the field, so one tap is counted once
   then encryption off again (Status2Reg bit 3). Frames that end in "CRC" carry a CRC_A worked out by the MFRC522 (CalcCRC command).
   Click the card or the key tag in the drawing to hold it over the reader; click again to take it away.
   Wiring: SDA (chip select) P0.6, SCK P0.7 (SCK1), MISO P0.8 (MISO1), MOSI P0.9 (MOSI1), RST P0.15, 3.3V to 3V3, GND to GND
   (IRQ not used). SSP1 at 500 kHz, mode 0. Serial console on UART0 at 9600 baud. CCLK = 4 MHz (internal RC). */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void tx(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void say(const char *s) { while (*s) tx(*s++); }
static void hex(uint8_t v) { tx("0123456789ABCDEF"[v >> 4]); tx("0123456789ABCDEF"[v & 15]); }
static void num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) tx(b[--i]); }
static void wait_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }

/* ---- MFRC522 registers over SPI: address byte (reg << 1), bit 7 = 1 to read ---- */
enum { CommandReg = 0x01, ComIrqReg = 0x04, DivIrqReg = 0x05, ErrorReg = 0x06, Status2Reg = 0x08, FIFODataReg = 0x09, FIFOLevelReg = 0x0A,
       ControlReg = 0x0C, BitFramingReg = 0x0D, CollReg = 0x0E, ModeReg = 0x11, TxControlReg = 0x14, TxASKReg = 0x15, CRCResultRegH = 0x21,
       CRCResultRegL = 0x22, TModeReg = 0x2A, TPrescalerReg = 0x2B, TReloadRegH = 0x2C, TReloadRegL = 0x2D, VersionReg = 0x37 };
enum { Idle = 0x00, CalcCRC = 0x03, Transceive = 0x0C, MFAuthent = 0x0E, SoftReset = 0x0F };
#define CS_LOW()  (LPC_GPIO0->FIOCLR = 1u << 6)
#define CS_HIGH() (LPC_GPIO0->FIOSET = 1u << 6)
static uint8_t spi(uint8_t b) { LPC_SSP1->DR = b; while (LPC_SSP1->SR & SSP_SR_BSY) ; return (uint8_t)LPC_SSP1->DR; }
static void wr(uint8_t r, uint8_t v) { CS_LOW(); spi((uint8_t)(r << 1)); spi(v); CS_HIGH(); }
static uint8_t rd(uint8_t r) { CS_LOW(); spi((uint8_t)(0x80 | (r << 1))); uint8_t v = spi(0); CS_HIGH(); return v; }
static void setb(uint8_t r, uint8_t m) { wr(r, rd(r) | m); }
static void clrb(uint8_t r, uint8_t m) { wr(r, rd(r) & (uint8_t)~m); }

/* CRC_A of n bytes, worked out by the MFRC522; appended low byte first */
static int crc(const uint8_t *d, int n, uint8_t *out) {
    wr(CommandReg, Idle); wr(DivIrqReg, 0x04); wr(FIFOLevelReg, 0x80);
    for (int i = 0; i < n; i++) wr(FIFODataReg, d[i]);
    wr(CommandReg, CalcCRC);
    uint32_t t = ms; while (!(rd(DivIrqReg) & 0x04)) if (ms - t > 50) return 0;
    wr(CommandReg, Idle); out[0] = rd(CRCResultRegL); out[1] = rd(CRCResultRegH); return 1;
}
/* send n bytes (the last one with 'bits' bits, 0 = all 8) and collect the answer; returns the number of bytes received, 0 = no answer (timeout), -1 = error */
static int xfer(uint8_t cmd, const uint8_t *d, int n, uint8_t bits, uint8_t *back, int max, uint8_t *lastbits) {
    uint8_t wait = cmd == MFAuthent ? 0x10 : 0x30;                /* IdleIRq, or RxIRq | IdleIRq */
    wr(CommandReg, Idle); wr(ComIrqReg, 0x7F); wr(FIFOLevelReg, 0x80);
    for (int i = 0; i < n; i++) wr(FIFODataReg, d[i]);
    wr(BitFramingReg, bits); wr(CommandReg, cmd);
    if (cmd == Transceive) setb(BitFramingReg, 0x80);            /* StartSend */
    uint32_t t = ms; uint8_t irq;
    do { irq = rd(ComIrqReg); if (ms - t > 40) return 0; } while (!(irq & wait) && !(irq & 0x01));
    clrb(BitFramingReg, 0x80);
    if (!(irq & wait)) return 0;                                  /* TimerIRq: the tag did not answer within 25 ms */
    if (rd(ErrorReg) & 0x13) return -1;                           /* buffer overflow, parity or protocol error */
    int k = rd(FIFOLevelReg); if (k > max) k = max;
    for (int i = 0; i < k; i++) back[i] = rd(FIFODataReg);
    if (lastbits) *lastbits = rd(ControlReg) & 7;
    return k;
}
static int with_crc(uint8_t *f, int n) { return crc(f, n, f + n) ? n + 2 : 0; }
static int crc_ok(const uint8_t *d, int n) { uint8_t c[2]; return n >= 3 && crc(d, n - 2, c) && c[0] == d[n - 2] && c[1] == d[n - 1]; }

static void rc522_init(void) {
    LPC_GPIO0->FIOCLR = 1u << 15; wait_ms(2); LPC_GPIO0->FIOSET = 1u << 15; wait_ms(50);   /* RST low, then high: hard reset; the oscillator starts */
    wr(CommandReg, SoftReset); wait_ms(50);
    wr(TModeReg, 0x80); wr(TPrescalerReg, 0xA9);                  /* timer starts after each frame, 13.56 MHz / 339 = 40 kHz ... */
    wr(TReloadRegH, 0x03); wr(TReloadRegL, 0xE8);                 /* ... 1000 counts = 25 ms: no answer by then = no tag */
    wr(TxASKReg, 0x40);                                           /* 100 % ASK modulation */
    wr(ModeReg, 0x3D);                                            /* CRC preset 6363h (ISO 14443-3 CRC_A) */
    setb(TxControlReg, 0x03);                                     /* antenna on: TX1 and TX2 drive the coil */
}

static const uint8_t KEY_A[6] = { 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF };

static void tag(void) {
    uint8_t b[18], f[18], lb; int n;
    clrb(CollReg, 0x80);
    f[0] = 0x26; if (xfer(Transceive, f, 1, 7, b, 2, &lb) != 2) return;   /* REQA, 7 bits: no answer = no (new) tag */
    f[0] = 0x93; f[1] = 0x20; if (xfer(Transceive, f, 2, 0, b, 5, &lb) != 5 || (b[0] ^ b[1] ^ b[2] ^ b[3]) != b[4]) { say("anticollision failed\r\n"); return; }
    uint8_t uid[4] = { b[0], b[1], b[2], b[3] };
    f[0] = 0x93; f[1] = 0x70; for (int i = 0; i < 5; i++) f[2 + i] = b[i];
    n = xfer(Transceive, f, with_crc(f, 7), 0, b, 3, &lb);
    if (n != 3 || !crc_ok(b, 3)) { say("select failed\r\n"); return; }
    say("tag "); for (int i = 0; i < 4; i++) { hex(uid[i]); tx(i < 3 ? ' ' : ','); }
    say(" SAK "); hex(b[0]); say(b[0] == 0x08 ? " (MIFARE Classic 1K)" : ""); say("\r\n");
    f[0] = 0x60; f[1] = 4; for (int i = 0; i < 6; i++) f[2 + i] = KEY_A[i]; for (int i = 0; i < 4; i++) f[8 + i] = uid[i];
    xfer(MFAuthent, f, 12, 0, b, 0, &lb);
    if (!(rd(Status2Reg) & 0x08)) { say("  authentication failed (key A of sector 1)\r\n"); return; }
    f[0] = 0x30; f[1] = 4;
    n = xfer(Transceive, f, with_crc(f, 2), 0, b, 18, &lb);
    if (n != 18 || !crc_ok(b, 18)) { say("  read failed\r\n"); clrb(Status2Reg, 0x08); return; }
    uint32_t count = b[0] | (b[1] << 8) | ((uint32_t)b[2] << 16) | ((uint32_t)b[3] << 24);
    count++;
    for (int i = 0; i < 16; i++) f[i] = 0; f[0] = (uint8_t)count; f[1] = (uint8_t)(count >> 8); f[2] = (uint8_t)(count >> 16); f[3] = (uint8_t)(count >> 24);
    uint8_t w[4] = { 0xA0, 4 };
    if (xfer(Transceive, w, with_crc(w, 2), 0, b, 1, &lb) != 1 || lb != 4 || (b[0] & 15) != 0x0A ||
        xfer(Transceive, f, with_crc(f, 16), 0, b, 1, &lb) != 1 || (b[0] & 15) != 0x0A) { say("  write failed\r\n"); clrb(Status2Reg, 0x08); return; }
    say("  tapped "); num(count); say(count == 1 ? " time\r\n" : " times\r\n");
    f[0] = 0x50; f[1] = 0x00; xfer(Transceive, f, with_crc(f, 2), 0, b, 1, &lb);   /* HALT: no answer expected */
    clrb(Status2Reg, 0x08);                                       /* encryption off for the next tag */
}

int main(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                   /* P0.2 TXD0, P0.3 RXD0 */
    LPC_PINCON->PINSEL0 |= (2u << 14) | (2u << 16) | (2u << 18);    /* P0.7 SCK1, P0.8 MISO1, P0.9 MOSI1 */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_GPIO0->FIOSET = 1u << 6; LPC_GPIO0->FIODIR |= (1u << 6) | (1u << 15);    /* SDA (chip select) idles high; RST */
    LPC_SC->PCONP |= PCONP_PCSSP1;
    LPC_SSP1->CR0 = 7; LPC_SSP1->CPSR = 2; LPC_SSP1->CR1 = SSP_CR1_SSE;   /* 8-bit, mode 0, SCK = PCLK / 2 = 500 kHz */
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;  /* 1 ms tick */
    rc522_init();
    say("RC522 ready, MFRC522 version "); hex(rd(VersionReg)); say("h. Hold a tag over the reader.\r\n");
    for (;;) { tag(); wait_ms(100); }
}
