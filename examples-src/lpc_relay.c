#include <stdint.h>
#include "lpc17xx.h"

/* Relay module on P0.4 switching a lamp (an LED with a 220 ohm resistor) from the 5 V supply, on for 1 s, off for 1 s.
   The module is set to high-level trigger: IN high = relay on. Most modules ship set to low-level trigger (IN low = on); a 3.3 V board
   may not switch a 5 V low-trigger module fully off, which is why this one uses high trigger.
   The contacts move about 8 ms after IN changes (data sheet: within 10 ms on, 5 ms off). COM connects to NC at rest and to NO when on.
   Wiring: relay VCC to the 5 V supply, GND to the board GND, IN to P0.4; COM to the 5 V supply, NO to the LED's anode,
   the LED's cathode through the resistor to GND. Serial console on UART0 at 9600 baud. CCLK = 4 MHz (internal RC). */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
static void puts_(const char *s) { for (; *s; s++) { while (!(LPC_UART0->LSR & 0x20)) { } LPC_UART0->THR = *s; } }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms tick */
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                     /* P0.2 = TXD0, P0.3 = RXD0 */
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_GPIO0->FIOCLR = 1u << 4;                                      /* relay off before the pin becomes an output */
    LPC_GPIO0->FIODIR |= 1u << 4;
    puts_("Relay on P0.4: 1 s on, 1 s off\r\n");
    for (;;) {
        LPC_GPIO0->FIOSET = 1u << 4; puts_("relay ON  (COM-NO closed: lamp on)\r\n");  delay_ms(1000);
        LPC_GPIO0->FIOCLR = 1u << 4; puts_("relay OFF (COM-NC closed: lamp off)\r\n"); delay_ms(1000);
    }
}
