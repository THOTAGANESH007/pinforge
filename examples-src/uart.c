#define RCC_APB2ENR (*(volatile unsigned *)0x40021018)
#define GPIOA_CRH   (*(volatile unsigned *)0x40010804)
#define USART1_SR   (*(volatile unsigned *)0x40013800)
#define USART1_DR   (*(volatile unsigned *)0x40013804)
#define USART1_BRR  (*(volatile unsigned *)0x40013808)
#define USART1_CR1  (*(volatile unsigned *)0x4001380C)

static void putc_(char c) { while (!(USART1_SR & 0x80)); USART1_DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(unsigned v) {
    char b[11]; int i = 0;
    do { b[i++] = '0' + v % 10; v /= 10; } while (v);
    while (i) putc_(b[--i]);
}

int main(void) {
    RCC_APB2ENR |= (1u << 2) | (1u << 14);     /* GPIOA and USART1 clocks */
    GPIOA_CRH = (GPIOA_CRH & ~0xF0u) | 0xB0u;  /* PA9 = USART1 TX: alternate-function push-pull output */
    USART1_BRR = 8000000 / 115200;
    USART1_CR1 = (1u << 13) | (1u << 3);       /* UE | TE */
    puts_("Hello from STM32F103!\r\n");
    for (unsigned n = 1;; n++) {
        puts_("count = "); putu(n * n); puts_("\r\n");
        for (volatile unsigned i = 0; i < 200000; i++);
    }
}
