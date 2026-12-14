#define RCC_APB2ENR (*(volatile unsigned *)0x40021018)
#define GPIOA_CRL   (*(volatile unsigned *)0x40010800)
#define GPIOA_CRH   (*(volatile unsigned *)0x40010804)
#define GPIOA_BSRR  (*(volatile unsigned *)0x40010810)
#define ADC1_SR     (*(volatile unsigned *)0x40012400)
#define ADC1_CR2    (*(volatile unsigned *)0x40012408)
#define ADC1_SMPR2  (*(volatile unsigned *)0x40012410)
#define ADC1_SQR3   (*(volatile unsigned *)0x40012434)
#define ADC1_DR     (*(volatile unsigned *)0x4001244C)
#define USART1_SR   (*(volatile unsigned *)0x40013800)
#define USART1_DR   (*(volatile unsigned *)0x40013804)
#define USART1_BRR  (*(volatile unsigned *)0x40013808)
#define USART1_CR1  (*(volatile unsigned *)0x4001380C)

static void tx(char c) { while (!(USART1_SR & 0x80)); USART1_DR = c; }
static void say(const char *s) { while (*s) tx(*s++); }
static void num(unsigned v) { char b[6]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) tx(b[--i]); }
static void delay(volatile unsigned n) { while (n--); }

int main(void) {
    RCC_APB2ENR |= (1u << 2) | (1u << 9) | (1u << 14);          /* GPIOA, ADC1, USART1 */
    GPIOA_CRL = (GPIOA_CRL & ~0x00F000F0u) | (0x2u << 20);      /* PA1 analog, PA5 output */
    GPIOA_CRH = (GPIOA_CRH & ~0xF0u) | 0xB0u;                   /* PA9 = USART1 TX (alternate-function push-pull) */
    USART1_BRR = 69; USART1_CR1 = (1u << 13) | (1u << 3);
    ADC1_SMPR2 = 7u << 3;                                       /* channel 1: 239.5 ADC cycles (a pot is a few kOhm source) */
    ADC1_CR2 = 1; delay(100);                                   /* power up, wait tSTAB (1 us) */
    ADC1_CR2 |= 4; while (ADC1_CR2 & 4);                        /* calibrate */
    ADC1_CR2 |= (1u << 20) | (7u << 17);                        /* EXTTRIG, EXTSEL = SWSTART: needed for SWSTART to start a conversion */
    ADC1_SQR3 = 1;                                              /* channel 1 = PA1      */
    say("ADC demo: wire a potentiometer SIG pin to PA1\r\n");
    for (;;) {
        ADC1_CR2 |= (1u << 22);                                 /* start conversion */
        while (!(ADC1_SR & 2));
        unsigned v = ADC1_DR;
        say("ADC1 = "); num(v); say("\r\n");
        GPIOA_BSRR = v > 2048 ? (1u << 5) : (1u << 21);         /* LED on above half scale */
        for (volatile unsigned i = 0; i < 120000; i++);
    }
}
