#include <stdint.h>
#include "lpc17xx.h"

/* Bluetooth LED on the LPC1768: an HC-05 module on UART1 lets a phone switch an LED on P2.0.
   The phone (the panel next to the module: a Bluetooth terminal app) connects to the module; from then on the module passes
   characters both ways at 9600 baud: what the phone sends comes out of the module's TXD into RXD1 (P0.16), and what the program
   sends on TXD1 (P0.15) appears on the phone. "1" switches the LED on, "0" off; the program answers on the phone.
   The module's STATE pin is high while a phone is connected: the program watches it on P0.17 and greets the phone.
   Serial Monitor on UART0 at 9600 baud. CCLK = 4 MHz (internal RC), PCLK = 1 MHz.
   Wiring: HC-05 VCC -> the 5 V supply (the module needs 3.6-6 V), GND -> GND, TXD -> P0.16, RXD -> P0.15, STATE -> P0.17;
   LED anode on P2.0, cathode to GND. */
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void say(const char *s) { while (*s) putc_(*s++); }               /* Serial Monitor */
static void tx1(char c) { while (!(LPC_UART1->LSR & LSR_THRE)); LPC_UART1->THR = c; }
static void bt(const char *s) { while (*s) tx1(*s++); }                  /* to the phone */

int main(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6) | (1u << 30);      /* P0.2 TXD0, P0.3 RXD0, P0.15 TXD1 */
    LPC_PINCON->PINSEL1 |= 1u << 0;                                 /* P0.16 RXD1 */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_UART1->LCR = LCR_DLAB | 3; LPC_UART1->DLL = 6; LPC_UART1->DLM = 0; LPC_UART1->FDR = (12u << 4) | 1; LPC_UART1->LCR = 3; LPC_UART1->FCR = 7;   /* 9600 8N1 */
    LPC_GPIO2->FIOCLR = 1u << 0; LPC_GPIO2->FIODIR |= 1u << 0;     /* LED off */
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~(3u << 2)) | (2u << 2);   /* P0.17 (STATE): no pull, the module drives it */
    say("HC-05 Bluetooth LED: connect the phone, then send 1 (LED on) or 0 (LED off)\r\n");
    int was = 0;
    for (;;) {
        int now = (LPC_GPIO0->FIOPIN >> 17) & 1;
        if (now != was) {
            was = now;
            say(now ? "phone connected\r\n" : "phone disconnected\r\n");
            if (now) bt("Hello from the LPC1768. Send 1 or 0.\r\n");
        }
        if (LPC_UART1->LSR & 1) {
            char c = (char)LPC_UART1->RBR;
            if (c == '1') { LPC_GPIO2->FIOSET = 1u << 0; bt("LED on\r\n"); say("phone sent 1: LED on\r\n"); }
            else if (c == '0') { LPC_GPIO2->FIOCLR = 1u << 0; bt("LED off\r\n"); say("phone sent 0: LED off\r\n"); }
            else if (c != '\r' && c != '\n') bt("send 1 or 0\r\n");
        }
    }
}
