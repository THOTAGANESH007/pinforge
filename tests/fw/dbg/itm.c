/* Debug (printf) through the ITM (tests/e2e_debug_x.js): the board header's ITM_SendChar, text on stimulus port 0. */
#ifdef BOARD_LPC
#include "lpc17xx.h"
#else
#include "stm32f1.h"
#endif
static volatile uint32_t counter;
static void itm_puts(const char *s) { while (*s) ITM_SendChar((uint8_t)*s++); }
int main(void) {
    for (uint32_t i = 0; i < 3; i++) {
        counter = i;
        itm_puts("loop ");
        ITM_SendChar('0' + i);
        ITM_SendChar('\n');
    }
    for (;;) { }
}
