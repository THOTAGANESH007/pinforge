#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): the LED on P1.18 is lit while the button on P2.11 (to GND, pull-up) is held. */
int main(void) {
    LPC_GPIO1->FIODIR |= 1u << 18;               /* P2.11: input with pull-up after reset */
    for (;;) {
        if (LPC_GPIO2->FIOPIN & (1u << 11)) LPC_GPIO1->FIOCLR = 1u << 18;   /* up: off */
        else LPC_GPIO1->FIOSET = 1u << 18;                                  /* held: on */
    }
}
