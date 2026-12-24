#include <stdint.h>
#include "stm32f4xx.h"

/* NUCLEO-F411RE at full speed: 100 MHz. The chip starts on its 16 MHz HSI. The board has no crystal for the HSE (X3 is
   empty); instead the ST-LINK feeds the 8 MHz clock of its own crystal to PH0, so the HSE is used in bypass mode (HSEBYP).
   The PLL makes 100 MHz from it: 8 MHz / M 4 = 2 MHz, x N 100 = 200 MHz (VCO), / P 2 = 100 MHz.
   Before switching: the voltage regulator to scale 1 (needed above 84 MHz), the flash to 3 wait states (RM0383 table 5:
   90-100 MHz at 3.3 V), and APB1 to / 2 (its limit is 50 MHz). The same busy loop is timed before and after. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void putc_(char c) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

static void tick_and_uart(uint32_t hclk, uint32_t pclk1) {
    SysTick->LOAD = hclk / 1000 - 1;                    /* 1 ms */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;
    while (!(USART2->SR & USART_SR_TC));                /* let the last byte out before the baud rate changes */
    USART2->BRR = (pclk1 + 57600) / 115200;             /* 16 MHz: 139, 50 MHz: 434 */
}
static uint32_t time_loop(void) {                       /* ms for 2,000,000 loop rounds */
    uint32_t t0 = ms;
    for (volatile uint32_t i = 0; i < 2000000; i++);
    return ms - t0;
}
static void clock_100mhz(void) {
    RCC->APB1ENR |= RCC_APB1ENR_PWREN;
    PWR->CR = (PWR->CR & ~PWR_CR_VOS) | PWR_CR_VOS;     /* regulator scale 1 */
    RCC->CR |= RCC_CR_HSEBYP | RCC_CR_HSEON;            /* 8 MHz from the ST-LINK on PH0 */
    while (!(RCC->CR & RCC_CR_HSERDY));
    RCC->PLLCFGR = RCC_PLLCFGR_PLLSRC_HSE | (4u << RCC_PLLCFGR_PLLM_Pos) | (100u << RCC_PLLCFGR_PLLN_Pos)
                 | (0u << RCC_PLLCFGR_PLLP_Pos) | (4u << RCC_PLLCFGR_PLLQ_Pos);    /* P = 2 (code 0) */
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY));
    while (!(PWR->CSR & PWR_CSR_VOSRDY));               /* scale 1 reached */
    FLASH->ACR = FLASH_ACR_LATENCY_3WS | FLASH_ACR_PRFTEN | FLASH_ACR_ICEN | FLASH_ACR_DCEN;
    while ((FLASH->ACR & FLASH_ACR_LATENCY) != FLASH_ACR_LATENCY_3WS);   /* the new latency is in place before the switch */
    RCC->CFGR = (RCC->CFGR & ~(RCC_CFGR_HPRE | RCC_CFGR_PPRE1 | RCC_CFGR_PPRE2)) | RCC_CFGR_PPRE1_DIV2;
    RCC->CFGR = (RCC->CFGR & ~RCC_CFGR_SW) | RCC_CFGR_SW_PLL;
    while ((RCC->CFGR & RCC_CFGR_SWS) != RCC_CFGR_SWS_PLL);
}

int main(void) {
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN;
    gpio_mode(GPIOA, 5, GPIO_OUT);
    gpio_af(GPIOA, 2, 7);
    USART2->CR1 = USART_CR1_UE | USART_CR1_TE;
    tick_and_uart(16000000, 16000000);

    puts_("16 MHz (HSI): 2,000,000 loop rounds take "); putu(time_loop()); puts_(" ms\r\n");
    clock_100mhz();
    tick_and_uart(100000000, 50000000);
    puts_("100 MHz (PLL from the ST-LINK's 8 MHz): the same loop takes "); putu(time_loop()); puts_(" ms\r\n");

    uint32_t next = 0, n = 0;
    for (;;) {
        if (ms < next) continue;
        next += 100;
        GPIOA->ODR ^= 1u << 5;                          /* LD2 at 5 Hz */
        if (++n % 20 == 0) { puts_("running at 100 MHz, "); putu(ms / 1000); puts_(" s\r\n"); }
    }
}
