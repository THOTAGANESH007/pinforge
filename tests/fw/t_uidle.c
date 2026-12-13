/* idle firmware for register-level tests (t_usart.js): the test drives the peripherals itself */
#include <stdint.h>
volatile uint32_t res[32];
int main(void) { for (;;) { } }
