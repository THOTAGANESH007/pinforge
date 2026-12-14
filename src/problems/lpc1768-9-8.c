#include <stdint.h>
#include "lpc17xx.h"

/* Module test 9: a command line over UART0 (9600 baud, 8N1). LED on P1.18. Characters arrive by the UART0 receive
   interrupt into a ring buffer; the main loop echoes them, handles Backspace, and runs a command at Enter.
   Commands: led on, led off, status, help. CCLK = 4 MHz, PCLK = 1 MHz. */
#define LED (1u << 18)

static volatile char rx[64];
static volatile uint32_t rx_in, rx_out;
void UART0_IRQHandler(void) {
    while (LPC_UART0->LSR & LSR_RDR) {           /* empty the FIFO: reading RBR clears the interrupt */
        char c = LPC_UART0->RBR;
        uint32_t next = (rx_in + 1) % 64;
        if (next != rx_out) { rx[rx_in] = c; rx_in = next; }
    }
}

static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static int is(const char *a, int n, const char *b) { int i = 0; while (i < n && b[i] && a[i] == b[i]) i++; return i == n && !b[i]; }

static void run(const char *line, int len) {
    if (is(line, len, "led on")) { LPC_GPIO1->FIOSET = LED; puts_("LED is on\r\n"); }
    else if (is(line, len, "led off")) { LPC_GPIO1->FIOCLR = LED; puts_("LED is off\r\n"); }
    else if (is(line, len, "status")) puts_(LPC_GPIO1->FIOPIN & LED ? "LED is on\r\n" : "LED is off\r\n");
    else if (is(line, len, "help")) puts_("commands: led on, led off, status, help\r\n");
    else { puts_("unknown command: "); for (int i = 0; i < len; i++) putc_(line[i]); puts_("\r\n"); }
}

int main(void) {
    LPC_GPIO1->FIODIR |= LED;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* TXD0, RXD0 */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;   /* 9615 baud, FIFOs on */
    LPC_UART0->IER = 1;                         /* an interrupt when data has been received */
    NVIC_EnableIRQ(UART0_IRQn);
    puts_("command line ready\r\n> ");

    static char line[32];
    int len = 0, too_long = 0;
    for (;;) {
        if (rx_out == rx_in) continue;
        char c = rx[rx_out]; rx_out = (rx_out + 1) % 64;
        if (c == '\r' || c == '\n') {
            puts_("\r\n");
            if (too_long) puts_("line too long\r\n");
            else if (len) run(line, len);
            len = 0; too_long = 0;
            puts_("> ");
        } else if (c == '\b' || c == 0x7F) {
            if (len) { len--; puts_("\b \b"); }      /* take the character off the screen too */
        } else if (len < (int)sizeof line) { line[len++] = c; putc_(c); }
        else too_long = 1;
    }
}
