/* The source-level debugger's test program (tests/e2e_debug_src.js): calls, recursion, a function pointer, an interrupt,
   and data of every kind for the Locals and Watch windows. The same file builds for the Blue Pill and the LPC1768 (SysTick only). */
#include <stdint.h>
typedef enum { IDLE, RUN, STOP } state_t;
struct point { int16_t x, y; };
struct rec { uint8_t id; char name[8]; struct point p; float gain; unsigned flag : 1, mode : 3; state_t st; };
static volatile uint32_t ticks;
struct rec recs[3] = { {1, "alpha", {10, -20}, 1.5f, 1, 5, RUN}, {2, "beta", {3, 4}, 0.25f, 0, 2, IDLE}, {3, "gamma", {-7, 8}, -2.0f, 1, 7, STOP} };
int (*op)(int, int);
const char *greeting = "hello";

static int add(int a, int b) { return a + b; }
static int fact(int n) {
    if (n <= 1)
        return 1;
    return n * fact(n - 1);
}
static int sum_x(const struct rec *r, int n) {
    int s = 0;
    for (int i = 0; i < n; i++)
        s += r[i].p.x;
    return s;
}
void SysTick_Handler(void) {
    ticks++;
}
#define STK ((volatile uint32_t *)0xE000E010)
int main(void) {
    STK[1] = 8000 - 1;
    STK[0] = 7;
    op = add;
    int f = fact(5);
    int s = sum_x(recs, 3);
    int t = op(f, s);
    recs[1].gain = t * 0.5f;
    for (;;) {
        uint32_t now = ticks;
        if (now > 3)
            recs[0].st = STOP;
    }
}
