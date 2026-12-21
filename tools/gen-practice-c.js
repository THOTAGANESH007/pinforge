'use strict';
/* Writes the reference solutions of the Embedded C practice problems (src/problems/pr-c-*--<board>.c) from the same template the starters use
   (prCStarter in src/ui/practice-data.js), with the function bodies below in place of the TODOs. Run it after changing a problem's template or a
   solution:  node tools/gen-practice-c.js  (tests/e2e_problems.js then checks that every solution passes and every starter fails). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ctx = {}; vm.runInNewContext(['problems-data.js', 'practice-data.js'].map(f => fs.readFileSync(path.join(ROOT, 'src/ui', f), 'utf8')).join('\n;\n') + ';this.P=PROBLEMS;this.S=prCStarter;this.D=PR_C', ctx);
const SOL = {
 'pr-c-popcount': `int popcount(uint32_t x) {
    int n = 0;
    while (x) { x &= x - 1; n++; }               /* clears the lowest 1 bit */
    return n;
}`,
 'pr-c-pow2': `int is_pow2(uint32_t x) {
    return x != 0 && (x & (x - 1)) == 0;          /* exactly one 1 bit */
}`,
 'pr-c-bitops': `uint32_t bit_op(uint32_t v, char op, int n) {
    uint32_t m = 1u << n;
    switch (op) {
    case 'S': return v | m;
    case 'C': return v & ~m;
    case 'T': return v ^ m;
    case 'G': return (v >> n) & 1u;
    }
    return v;
}`,
 'pr-c-swap32': `uint32_t swap32(uint32_t x) {
    return (x >> 24) | ((x >> 8) & 0x0000FF00u) | ((x << 8) & 0x00FF0000u) | (x << 24);
}`,
 'pr-c-revbits': `uint32_t reverse_bits(uint32_t x) {
    uint32_t r = 0;
    for (int i = 0; i < 32; i++) { r = (r << 1) | (x & 1u); x >>= 1; }
    return r;
}`,
 'pr-c-nibbles': `uint8_t swap_nibbles(uint8_t x) {
    return (uint8_t)((x << 4) | (x >> 4));
}`,
 'pr-c-atoi': `int32_t my_atoi(const char *s) {
    while (*s == ' ') s++;
    int neg = 0;
    if (*s == '+' || *s == '-') { neg = *s == '-'; s++; }
    uint32_t v = 0;
    while (*s >= '0' && *s <= '9') v = v * 10 + (uint32_t)(*s++ - '0');
    return (int32_t)(neg ? 0u - v : v);           /* built unsigned: -2147483648 does not overflow */
}`,
 'pr-c-itoa': `void my_itoa(int32_t v, char *out) {
    uint32_t u = (uint32_t)v;
    if (v < 0) { *out++ = '-'; u = 0u - u; }      /* the size of v, also for -2147483648 */
    char b[10]; int n = 0;
    do { b[n++] = (char)('0' + u % 10); u /= 10; } while (u);
    while (n) *out++ = b[--n];
    *out = 0;
}`,
 'pr-c-strrev': `void str_reverse(char *s) {
    int j = 0; while (s[j]) j++;
    for (int i = 0, k = j - 1; i < k; i++, k--) { char t = s[i]; s[i] = s[k]; s[k] = t; }
}`,
 'pr-c-palindrome': `static int alnum(char c) { return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z'); }
static char lower(char c) { return c >= 'A' && c <= 'Z' ? (char)(c + 32) : c; }
int is_palindrome(const char *s) {
    int i = 0, j = 0; while (s[j]) j++; j--;
    while (i < j) {
        if (!alnum(s[i])) { i++; continue; }
        if (!alnum(s[j])) { j--; continue; }
        if (lower(s[i]) != lower(s[j])) return 0;
        i++; j--;
    }
    return 1;
}`,
 'pr-c-bitfield': `static uint32_t ones(int width) { return width >= 32 ? 0xFFFFFFFFu : (1u << width) - 1u; }
uint32_t field_get(uint32_t reg, int pos, int width) {
    return (reg >> pos) & ones(width);
}
uint32_t field_set(uint32_t reg, int pos, int width, uint32_t val) {
    uint32_t mask = ones(width) << pos;
    return (reg & ~mask) | ((val << pos) & mask);
}`,
 'pr-c-bcd': `uint8_t to_bcd(uint8_t v) {
    return (uint8_t)(((v / 10) << 4) | (v % 10));
}
uint8_t from_bcd(uint8_t b) {
    return (uint8_t)((b >> 4) * 10 + (b & 0x0F));
}`,
 'pr-c-ringbuf': `int rb_put(uint8_t v) {
    if (rb_count == RB_SIZE) return 0;               /* full */
    rb[rb_head] = v; rb_head = (rb_head + 1) % RB_SIZE; rb_count++;
    return 1;
}
int rb_get(uint8_t *v) {
    if (rb_count == 0) return 0;                     /* empty */
    *v = rb[rb_tail]; rb_tail = (rb_tail + 1) % RB_SIZE; rb_count--;
    return 1;
}`,
 'pr-c-crc8': `uint8_t crc8(const uint8_t *d, int n) {
    uint8_t c = 0;
    for (int i = 0; i < n; i++) {
        c ^= d[i];
        for (int k = 0; k < 8; k++) c = (c & 0x80) ? (uint8_t)((c << 1) ^ 0x07) : (uint8_t)(c << 1);
    }
    return c;
}`,
 'pr-c-crc16': `uint16_t crc16_modbus(const uint8_t *d, int n) {
    uint16_t c = 0xFFFF;
    for (int i = 0; i < n; i++) {
        c ^= d[i];
        for (int k = 0; k < 8; k++) c = (c & 1) ? (uint16_t)((c >> 1) ^ 0xA001) : (uint16_t)(c >> 1);
    }
    return c;
}`,
 'pr-c-debounce': `int debounce(struct deb *d, int raw) {
    if (raw == d->stable) d->count = 0;
    else if (++d->count >= 5) { d->stable = raw; d->count = 0; }
    return d->stable;
}`,
 'pr-c-movavg': `int32_t avg4(struct avg *a, int32_t x) {
    if (a->n == 4) a->sum -= a->buf[a->i];       /* the oldest sample leaves */
    else a->n++;
    a->buf[a->i] = x; a->sum += x; a->i = (a->i + 1) & 3;
    return a->sum / a->n;
}`,
 'pr-c-isqrt': `uint32_t isqrt(uint32_t x) {
    uint32_t r = 0;
    for (uint32_t bit = 1u << 15; bit; bit >>= 1) {   /* the result has at most 16 bits: try each from the top */
        uint32_t t = r | bit;
        if (t * t <= x) r = t;
    }
    return r;
}`,
 'pr-c-cmdparse': `static int led = 0; static uint32_t value = 0;
static int same(const char *a, const char *b) { while (*a && *a == *b) { a++; b++; } return *a == *b; }
static void copy(char *d, const char *s) { while ((*d++ = *s++)) { } }
void handle(const char *cmd, char *reply) {
    if (same(cmd, "LED ON")) { led = 1; copy(reply, "OK"); }
    else if (same(cmd, "LED OFF")) { led = 0; copy(reply, "OK"); }
    else if (same(cmd, "LED?")) copy(reply, led ? "ON" : "OFF");
    else if (same(cmd, "GET")) { char b[11]; int n = 0; uint32_t v = value; do { b[n++] = (char)('0' + v % 10); v /= 10; } while (v); while (n) *reply++ = b[--n]; *reply = 0; }
    else if (cmd[0] == 'S' && cmd[1] == 'E' && cmd[2] == 'T' && cmd[3] == ' ') {
        const char *s = cmd + 4; uint32_t v = 0; int d = 0;
        while (*s >= '0' && *s <= '9') { v = v * 10 + (uint32_t)(*s++ - '0'); d++; }
        if (!d || *s || v > 100) copy(reply, "ERR"); else { value = v; copy(reply, "OK"); }
    }
    else copy(reply, "ERR");
}`,
 'pr-c-q15': `int16_t q15_mul(int16_t a, int16_t b) {
    int32_t p = ((int32_t)a * b + 0x4000) >> 15;   /* rounded to the nearest */
    if (p > 32767) p = 32767;                     /* only -1 x -1 */
    return (int16_t)p;
}`,
 'pr-c-fsm': `enum light next_state(enum light s, char ev) {
    if (ev == 'E') return RED;
    switch (s) {
    case RED:    return ev == 'T' ? GREEN : RED;
    case GREEN:  return ev == 'T' || ev == 'P' ? YELLOW : GREEN;
    case YELLOW: return ev == 'T' ? RED : YELLOW;
    }
    return s;
}`,
 'pr-c-slip': `#define END 0xC0
#define ESC 0xDB
#define ESC_END 0xDC
#define ESC_ESC 0xDD
int slip_encode(const uint8_t *in, int n, uint8_t *out) {
    int k = 0;
    out[k++] = END;
    for (int i = 0; i < n; i++) {
        if (in[i] == END) { out[k++] = ESC; out[k++] = ESC_END; }
        else if (in[i] == ESC) { out[k++] = ESC; out[k++] = ESC_ESC; }
        else out[k++] = in[i];
    }
    out[k++] = END;
    return k;
}`,
 'pr-c-printf': `int mini_sprintf(char *out, const char *fmt, int32_t a, int32_t b) {
    int32_t args[2] = { a, b }; int ai = 0, n = 0;
    while (*fmt) {
        if (*fmt != '%') { out[n++] = *fmt++; continue; }
        fmt++;
        if (*fmt == '%') { out[n++] = '%'; fmt++; continue; }
        char pad = ' '; int w = 0;
        if (*fmt == '0') { pad = '0'; fmt++; }
        while (*fmt >= '0' && *fmt <= '9') w = w * 10 + (*fmt++ - '0');
        char c = *fmt++; int32_t v = ai < 2 ? args[ai++] : 0;
        if (c == 'c') { out[n++] = (char)v; continue; }
        char d[12]; int k = 0, neg = 0; uint32_t u = (uint32_t)v;
        if (c == 'd' && v < 0) { neg = 1; u = 0u - u; }
        uint32_t base = (c == 'x' || c == 'X') ? 16 : 10;
        const char *dig = c == 'X' ? "0123456789ABCDEF" : "0123456789abcdef";
        do { d[k++] = dig[u % base]; u /= base; } while (u);
        int len = k + neg;
        if (neg && pad == '0') out[n++] = '-';
        for (; len < w; len++) out[n++] = pad;
        if (neg && pad != '0') out[n++] = '-';
        while (k) out[n++] = d[--k];
    }
    out[n] = 0;
    return n;
}`,
 'pr-c-pid': `int32_t pid_step(struct pid *c, int32_t sp, int32_t pv) {
    int32_t e = sp - pv;
    c->integ += e;
    if (c->integ > c->imax) c->integ = c->imax;   /* anti-windup */
    if (c->integ < -c->imax) c->integ = -c->imax;
    int32_t d = e - c->prev_e; c->prev_e = e;
    int32_t u = (c->kp * e + c->ki * c->integ + c->kd * d) / 256;
    if (u < 0) u = 0;
    if (u > 1000) u = 1000;
    return u;
}`,
 'pr-c-pool': `static void *head;
void pool_init(void) {
    for (int i = 0; i < NBLK; i++) *(void **)pool[i] = i + 1 < NBLK ? (void *)pool[i + 1] : 0;   /* each free block holds the next one */
    head = pool[0];
}
void *blk_alloc(void) {
    void *b = head;
    if (b) head = *(void **)b;
    return b;
}
void blk_free(void *p) {
    if (!p) return;
    *(void **)p = head; head = p;
}`};
let n = 0;
for (const base of Object.keys(ctx.D)) {
  if (!SOL[base]) throw new Error('no solution for ' + base);
  for (const b of ['lpc1768', 'bluepill']) {
    const src = ctx.S(b, ctx.D[base], SOL[base]).replace('main() reads it, calls your code and sends the answer back.', 'main() reads it, calls the code and sends the answer back.').replace('Write only the part between the two marks.', 'Reference solution (practice).');
    fs.writeFileSync(path.join(ROOT, 'src/problems', base + '--' + b + '.c'), src); n++;
  }
}
console.log('wrote', n, 'solutions');
