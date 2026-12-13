#include <stdint.h>
#include "lpc17xx.h"
/* UART1: loopback, U1MSR / modem interrupt, FIFOLVL, auto-CTS, modem input pins, DTR / RTS outputs, RS-485 (direction control, multidrop,
   auto address detect), parity errors, auto-RTS. The test (tests/t_uart1.js) drives the modem input pins and sends frames with their 9th bit;
   at each wait(n) the program stops until the test writes n to go. CCLK = 4 MHz (IRC), PCLK = 1 MHz, DLL = 1: 62500 baud, 64 CPU cycles a bit. */
#define U1 LPC_UART1
volatile uint32_t res[80], phase, go, nmi, iirSeen, msrSeen;
static void wait(uint32_t p) { phase = p; while (go != p) { } }
static uint32_t drain(void) { uint32_t a = 0, l; do { l = U1->LSR; a |= l; } while (!(l & 0x40)); return a; }   /* every LSR bit seen while waiting (a read clears OE) */
static void delay(int n) { for (volatile int i = 0; i < n; i++) { } }
void UART1_IRQHandler(void) { uint32_t i = U1->IIR; if ((i & 0xF) == 0) { iirSeen = i; msrSeen = U1->MSR; nmi++; } }
int main(void) {
  res[1] = U1->MSR; res[2] = U1->MCR; res[3] = U1->RS485CTRL | U1->ADRMATCH << 8 | U1->RS485DLY << 16;
  U1->LCR = 0x83; U1->DLL = 1; U1->DLM = 0; U1->LCR = 0x03; U1->FCR = 0x07;
  LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(3u << 30)) | 1u << 30; LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~3u) | 1u;   /* P0.15 TXD1, P0.16 RXD1 */
  /* loopback: the bytes come back to the receiver, nothing on TXD1 */
  U1->MCR = 0x10; U1->THR = 'A'; U1->THR = 'B'; U1->THR = 'C'; drain(); delay(20);
  res[7] = U1->FIFOLVL; res[4] = U1->RBR; res[5] = U1->RBR; res[6] = U1->RBR;
  /* U1MSR in loopback: bits 7:4 follow U1MCR bits 1, 0, 2, 3 */
  res[8] = U1->MSR; U1->MCR = 0x1F; res[9] = U1->MCR; res[10] = U1->MSR; res[11] = U1->MSR; U1->MCR = 0x10; res[12] = U1->MSR;
  /* modem status interrupt (U1IER bit 3) from DTR -> DSR in loopback */
  U1->IER = 8; NVIC_EnableIRQ(UART1_IRQn); U1->MCR = 0x11; delay(10); res[13] = nmi; res[14] = iirSeen; res[15] = msrSeen; U1->IER = 0; NVIC_DisableIRQ(UART1_IRQn);
  /* FIFOLVL: 17 bytes written (one goes straight to the shift register), then all received in loopback: the 17th overruns */
  U1->MCR = 0x10; for (int i = 0; i < 17; i++) U1->THR = 0x40 + i; res[16] = *(volatile uint32_t *)&U1->FIFOLVL; res[18] = drain(); delay(20);
  res[17] = *(volatile uint32_t *)&U1->FIFOLVL; res[18] |= U1->LSR; U1->FCR = 0x07; res[19] = U1->FIFOLVL;
  /* auto-CTS: CTS1 on P0.17 held high (inactive) by the test: the byte waits */
  U1->MCR = 0x80; LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(3u << 2)) | 1u << 2; (void)U1->MSR;
  U1->THR = 'X'; delay(300); res[20] = U1->LSR; wait(1);              /* the test pulls P0.17 low */
  drain(); res[21] = U1->MSR; U1->MCR = 0;
  /* modem inputs DCD P0.18, DSR P0.19, RI P0.21 */
  LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~((3u << 4) | (3u << 6) | (3u << 10))) | 1u << 4 | 1u << 6 | 1u << 10; res[22] = U1->MSR; wait(2);   /* the test pulls them low */
  res[23] = U1->MSR; wait(3);                                          /* the test lets RI go high */
  res[24] = U1->MSR;
  /* DTR P0.20 and RTS P0.22 driven from U1MCR (active low) */
  LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~((3u << 8) | (3u << 12))) | 1u << 8 | 1u << 12; wait(4);   /* the test looks at the idle levels */
  U1->MCR = 3; res[25] = (LPC_GPIO0->FIOPIN >> 20 & 1) | (LPC_GPIO0->FIOPIN >> 22 & 1) << 1; wait(5);
  U1->MCR = 0; res[26] = (LPC_GPIO0->FIOPIN >> 20 & 1) | (LPC_GPIO0->FIOPIN >> 22 & 1) << 1;
  /* RS-485 auto direction control on RTS, 5 bit times delay; then inverted; then on DTR */
  U1->RS485DLY = 5; U1->RS485CTRL = 0x10; wait(6); U1->THR = 0x55; U1->THR = 0xAA; drain(); delay(200); wait(7);
  U1->RS485DLY = 0; U1->RS485CTRL = 0x30; wait(8); U1->THR = 0x01; drain(); delay(50); wait(9);
  U1->RS485CTRL = 0x18; wait(10); U1->THR = 0x02; drain(); delay(50); wait(11); U1->RS485CTRL = 0;
  /* RS-485 normal multidrop mode, 8 bits with parity forced to 0: an address (9th bit 1) gives a parity error */
  U1->LCR = 0x3B; U1->RS485CTRL = 0x01; wait(12);                       /* the test sends 0x11 (data), 0x42 (address), 0x22 (data) */
  res[27] = U1->LSR; res[28] = U1->RBR; res[29] = U1->LSR; res[30] = U1->RBR; res[31] = U1->LSR; res[32] = U1->RBR; res[33] = U1->LSR;
  U1->RS485CTRL = 0x03; wait(13);                                        /* receiver off: 0x33 (data), 0x55 (address), 0x66 (data) */
  res[34] = U1->LSR; res[35] = U1->RBR; res[36] = U1->LSR;
  /* auto address detect, address 0x42, receiver off to start with */
  U1->ADRMATCH = 0x42; U1->RS485CTRL = 0x07; wait(14);                   /* 0x10 d, 0x41 a, 0x42 a, 0x20 d, 0x43 a, 0x30 d */
  res[37] = U1->RS485CTRL; res[38] = U1->RBR; res[39] = U1->RBR; res[40] = U1->LSR & 1;
  U1->RS485CTRL = 0x05; wait(15);                                        /* receiver on: 0x42 a, 0x21 d: both stored */
  res[41] = U1->RS485CTRL; res[42] = U1->RBR; res[43] = U1->RBR;
  /* multidrop without a parity bit in the frame: reported */
  U1->LCR = 0x03; U1->RS485CTRL = 0x01; wait(16); while (U1->LSR & 1) (void)U1->RBR; U1->RS485CTRL = 0;
  /* even parity: a frame with the wrong parity bit sets PE, and the RX line status interrupt reads IIR = 6 */
  U1->LCR = 0x1B; U1->IER = 4; wait(17);                                 /* 0x01 with parity bit 0 (wrong), 0x03 with parity bit 0 (right) */
  res[44] = U1->IIR & 0xF; res[45] = U1->LSR; res[46] = U1->IIR & 0xF; res[47] = U1->RBR; res[48] = U1->LSR; res[49] = U1->RBR; U1->IER = 0;
  /* receiver disabled without multidrop mode */
  U1->LCR = 0x03; U1->RS485CTRL = 0x02; wait(18); res[50] = U1->LSR & 1; U1->RS485CTRL = 0;
  /* auto-RTS, receive trigger level 4 */
  U1->FCR = 0x47; U1->MCR = 0x40; res[51] = U1->MCR; wait(19);          /* the test sends 4 bytes: RTS1 goes high */
  res[52] = U1->MCR; (void)U1->RBR; (void)U1->RBR; res[53] = U1->MCR; (void)U1->RBR; res[54] = U1->MCR; wait(20);
  U1->MCR = 0;
  /* UART0 has no MCR / MSR (reserved): reads 0 */
  LPC_UART0->LCR = 3; res[55] = *(volatile uint32_t *)0x4000C010 | *(volatile uint32_t *)0x4000C018;
  res[0] = 0xC0DE; for (;;) { }
}
