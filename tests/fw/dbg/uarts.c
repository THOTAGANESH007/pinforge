/* For the debugger's UART windows (tests/e2e_debug_ui.js): the Blue Pill's three USARTs at 8 MHz (HSI), BRR 69 = 115942 baud, 8N1.
   USART1 sends "one", USART2 "two", USART3 "three" and a 0x01 byte; then USART2 sends back each byte it receives, a-z made upper case. */
#define REG(a) (*(volatile unsigned *)(a))
#define U1 0x40013800u
#define U2 0x40004400u
#define U3 0x40004800u
static void init(unsigned b) { REG(b + 0x08) = 69; REG(b + 0x0C) = (1u << 13) | (1u << 3) | (1u << 2); }
static void put(unsigned b, char c) { while (!(REG(b) & (1u << 7))) { } REG(b + 4) = (unsigned char)c; }
static void say(unsigned b, const char *s) { while (*s) put(b, *s++); }
int main(void) {
    REG(0x40021018) |= (1u << 0) | (1u << 2) | (1u << 3) | (1u << 14);   /* AFIO, GPIOA, GPIOB, USART1 clocks */
    REG(0x4002101C) |= (1u << 17) | (1u << 18);                          /* USART2, USART3 clocks */
    /* TX pins as alternate-function push-pull outputs (0xB): PA9 (USART1), PA2 (USART2), PB10 (USART3); the RX pins stay floating inputs */
    REG(0x40010804) = (REG(0x40010804) & ~(0xFu << 4)) | (0xBu << 4);
    REG(0x40010800) = (REG(0x40010800) & ~(0xFu << 8)) | (0xBu << 8);
    REG(0x40010C04) = (REG(0x40010C04) & ~(0xFu << 8)) | (0xBu << 8);
    init(U1); init(U2); init(U3);
    say(U1, "one\n"); say(U2, "two\n"); say(U3, "three\x01\n");
    for (;;) {
        if (REG(U2) & (1u << 5)) { char c = (char)REG(U2 + 4); if (c >= 'a' && c <= 'z') c -= 32; put(U2, c); }
    }
}
