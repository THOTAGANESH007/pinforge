#include <stdint.h>
#include "lpc17xx.h"

/* Module 6 test: blink, button and UART together. LED on P1.18, button on P2.10 (to GND, internal pull-up),
   UART0 at 9600 baud 8N1. CCLK = 4 MHz, PCLK = 1 MHz. */
#define LED    (1u << 18)
#define BTN    (1u << 10)
#define QUIET  20                              /* ms without edges before a new press counts */

static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }

static volatile uint32_t ms;                   /* written only by SysTick */
void SysTick_Handler(void) { ms++; }

/* ---- the button: a GPIO interrupt with a quiet-time debounce (lesson 6.3) ---- */
static volatile uint32_t presses;              /* written only by the handler */
static uint32_t last_edge;                     /* used only by the handler */

void EINT3_IRQHandler(void) {
    uint32_t r = LPC_GPIOINT->IO2IntStatR, f = LPC_GPIOINT->IO2IntStatF;
    LPC_GPIOINT->IO2IntClr = r | f;
    if (!((r | f) & BTN)) return;
    if ((f & BTN) && ms - last_edge >= QUIET) presses++;
    last_edge = ms;
}

/* ---- received characters: a ring buffer filled by the interrupt (lesson 6.4) ---- */
#define RX_SIZE 64
static volatile char rx[RX_SIZE];
static volatile uint32_t rx_in, rx_out;        /* rx_in: the handler only; rx_out: main() only */

void UART0_IRQHandler(void) {
    while (LPC_UART0->LSR & LSR_RDR) {
        char c = LPC_UART0->RBR;
        uint32_t next = (rx_in + 1) % RX_SIZE;
        if (next != rx_out) { rx[rx_in] = c; rx_in = next; }
    }
}
static int rx_get(char *c) {
    if (rx_out == rx_in) return 0;
    *c = rx[rx_out];
    rx_out = (rx_out + 1) % RX_SIZE;
    return 1;
}

/* ---- small helpers ---- */
static int same(const char *a, const char *b) { while (*a && *a == *b) { a++; b++; } return *a == *b; }
static int to_uint(const char *s, uint32_t *out) {      /* 1 for a whole number that fits, else 0 */
    uint32_t v = 0;
    if (!*s) return 0;
    for (; *s; s++) {
        if (*s < '0' || *s > '9') return 0;
        uint32_t d = (uint32_t)(*s - '0');
        if (v > (0xFFFFFFFFu - d) / 10) return 0;       /* it would overflow (lesson 5.1) */
        v = v * 10 + d;
    }
    *out = v;
    return 1;
}

/* ---- the tasks (lesson 6.2) ---- */
static void task_blink(void);
static void task_button(void);
static void task_input(void);

struct task { void (*run)(void); uint32_t period; uint32_t last; };
enum { T_BLINK, T_BUTTON, T_INPUT, TASK_COUNT };
static struct task tasks[TASK_COUNT] = {
    [T_BLINK]  = { task_blink,  500, 0 },
    [T_BUTTON] = { task_button, 10,  0 },
    [T_INPUT]  = { task_input,  0,   0 },      /* every round of the loop */
};

static int paused;                             /* owned by main(): the handler only counts presses */
static char line[32];
static uint32_t len;

static void task_blink(void) {
    if (paused) return;
    if (LPC_GPIO1->FIOPIN & LED) LPC_GPIO1->FIOCLR = LED; else LPC_GPIO1->FIOSET = LED;
}

static void task_button(void) {
    static uint32_t seen;
    uint32_t p = presses;                      /* one 32-bit read, one writer: no critical section */
    for (; seen != p; seen++) {
        paused = !paused;
        if (paused) LPC_GPIO1->FIOCLR = LED;
        puts_(paused ? "\r\npaused\r\n> " : "\r\nrunning\r\n> ");
        for (uint32_t i = 0; i < len; i++) putc_(line[i]);   /* what was being typed */
    }
}

static void run_line(char *s) {
    char *arg = s;
    while (*arg && *arg != ' ') arg++;
    if (*arg) *arg++ = '\0';
    while (*arg == ' ') arg++;

    if (same(s, "rate")) {
        uint32_t n;
        if (!to_uint(arg, &n) || n < 50 || n > 2000) { puts_("rate: give 50 to 2000 ms\r\n"); return; }
        tasks[T_BLINK].period = n;
        puts_("rate "); put_uint(n); puts_(" ms\r\n");
    } else if (same(s, "status")) {
        puts_(paused ? "paused" : "running");
        puts_(", rate "); put_uint(tasks[T_BLINK].period);
        puts_(" ms, presses "); put_uint(presses); puts_("\r\n");
    } else {
        puts_("unknown command: "); puts_(s); puts_("\r\n");
    }
}

static void task_input(void) {
    char c;
    while (rx_get(&c)) {
        if (c == '\r') {
            puts_("\r\n");
            line[len] = '\0';
            if (len) run_line(line);
            len = 0;
            puts_("> ");
        } else if (c == '\b' || c == 0x7F) {
            if (len) { len--; puts_("\b \b"); }
        } else if (c != '\n' && len < sizeof line - 1) {
            line[len++] = c;
            putc_(c);
        }
    }
}

int main(void) {
    uart0_init();
    LPC_GPIO1->FIODIR |= LED;
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    LPC_GPIOINT->IO2IntEnF = BTN;              /* both edges of P2.10 */
    LPC_GPIOINT->IO2IntEnR = BTN;
    LPC_GPIOINT->IO2IntClr = 0xFFFFFFFF;
    NVIC_EnableIRQ(EINT3_IRQn);

    LPC_UART0->IER = 1;                        /* receive interrupt */
    NVIC_EnableIRQ(UART0_IRQn);

    puts_("ready\r\n> ");
    for (;;) {
        for (uint32_t i = 0; i < TASK_COUNT; i++) {
            struct task *t = &tasks[i];
            if (ms - t->last >= t->period) { t->last += t->period; t->run(); }
        }
    }
}
