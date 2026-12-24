/* NUCLEO-F411RE debugger test (tests/e2e_debug_f4.js): float code on the Cortex-M4F's FPU at -O0 and -Os. */
#include "stm32f4xx.h"
volatile float out;
volatile int ticks;
__attribute__((noinline)) float scale(float x, float k) {
    float y = x * k;
    return y + 0.5f;
}
int main(void) {
    float acc = 0.0f;
    int n = 0;
    for (int i = 0; i < 4; i++) {
        acc = scale(acc + 1.0f, 1.5f);
        n++;
    }
    out = acc;
    ticks = n;
    for (;;) { ticks++; }
}
