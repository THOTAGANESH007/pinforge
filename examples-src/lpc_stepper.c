#include <stdint.h>
#include "lpc17xx.h"

/* 28BYJ-48 stepper on a ULN2003 board: IN1-IN4 = P0.6-P0.9; + and - from the 5 V supply (- also to the board GND).
   Half steps A, AB, B, BC, C, CD, D, DA: 4096 per turn (5.625 degrees / 64). One step every 2 ms = 500 steps a second, inside the start rate
   the data sheet guarantees (600 a second from standstill); much faster steps from standstill are missed and the motor stalls.
   It turns a quarter of a turn (1024 steps) clockwise, waits, comes back, and turns the coils off while it waits. Serial console on UART0. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
static void puts_(const char *s) { for (; *s; s++) { while (!(LPC_UART0->LSR & 0x20)) { } LPC_UART0->THR = *s; } }
static const uint8_t HALF[8] = { 1, 3, 2, 6, 4, 12, 8, 9 };   /* bit 0 = coil A (IN1) ... bit 3 = coil D (IN4) */
static int k;
static void coils(uint32_t b) { LPC_GPIO0->FIOPIN = (LPC_GPIO0->FIOPIN & ~(0xFu << 6)) | (b << 6); }   /* all four in one write */
static void steps(int n, int dir) { for (int i = 0; i < n; i++) { k = (k + dir) & 7; coils(HALF[k]); delay_ms(2); } }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_GPIO0->FIODIR |= 0xFu << 6;
    for (;;) {
        puts_("90 degrees clockwise\r\n"); steps(1024, 1);
        coils(0); delay_ms(800);
        puts_("back to 0\r\n"); steps(1024, -1);
        coils(0); delay_ms(800);
    }
}
