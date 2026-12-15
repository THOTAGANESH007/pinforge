---
id: stm32-blue-pill-15-2
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: rtc PB7 PB6; lux PB7 PB6
test: lux 340; run 800ms; expect serial "data logger: 0 records in the EEPROM, room for 512, one every 10 s\r\nthe clock is not set: type set YYYY-MM-DD HH:MM:SS"; type "set 2026-12-14 09:30:00\r"; run 200ms; expect serial "set: 2026-12-14 09:30:00"; type "every 1\r"; run 200ms; expect serial "0 records in the EEPROM, room for 512, one every 1 s"; run 3000ms; expect serial "record 1, 2026-12-14 09:30:01, 25.00, 340\r\n"; expect serial "record 3, 2026-12-14 09:30:03, 25.00, 340\r\n"; lux 85; type "dump\r"; run 500ms; expect serial "n, date and time, temperature C, light lx\r\n1, 2026-12-14 09:30:01, 25.00, 340\r\n2, 2026-12-14 09:30:02, 25.00, 340"; reset; mark; run 800ms; expect serial "data logger: 3 records in the EEPROM, room for 509, one every 10 s\r\n"; run 10500ms; expect serial "record 4, 2026-12-14 09:30:1"; expect serial ", 25.00, 85\r\n"; type "clear\r"; run 300ms; expect serial "log cleared"; type "?\r"; run 200ms; expect serial "0 records in the EEPROM, room for 512"
tested: 2026-12-15
seo_title: STM32 Blue Pill project: environment data logger with a DS3231 clock, BH1750 light sensor and AT24C32 EEPROM on one I2C bus, packed time stamps and CSV export
description: A complete STM32F103 data logger on one I2C bus. The DS3231 gives the time (BCD, with the OSF flag telling a lost time) and the temperature, the BH1750 the light, and 8-byte records go into the AT24C32 EEPROM with ACK polling: 512 records that survive power loss. One i2c_xfer() for every transfer, the end of the log found at start, commands to set the clock, change the interval, dump CSV and clear.
---
# Project: environment data logger

## What you will build

A box that writes down the temperature and the light every few seconds, with the date and time, and keeps the list when the power is off. Later you plug it into a computer and get a table you can open in a spreadsheet. Three modules share one I2C bus: a DS3231 clock module (which also has a thermometer and a 4 KB EEPROM on board) and a BH1750 light sensor.

```text
data logger: 0 records in the EEPROM, room for 512, one every 10 s
the clock is not set: type set YYYY-MM-DD HH:MM:SS
> set 2026-12-14 09:30:00
set: 2026-12-14 09:30:00
> every 1
0 records in the EEPROM, room for 512, one every 1 s
record 1, 2026-12-14 09:30:01, 25.00, 340
record 2, 2026-12-14 09:30:02, 25.00, 340
record 3, 2026-12-14 09:30:03, 25.00, 340
> dump
n, date and time, temperature C, light lx
1, 2026-12-14 09:30:01, 25.00, 340
2, 2026-12-14 09:30:02, 25.00, 340
3, 2026-12-14 09:30:03, 25.00, 340
```

(">" marks what you type.) The specification:

| Requirement | Value |
|---|---|
| Measured | Temperature (0.25 C steps) and light (1 lx steps) |
| Time stamps | Date and time to the second, from a battery-backed clock |
| Interval | 10 s at start, 1 to 3600 s with `every N` |
| Storage | 512 records in the EEPROM, kept without power |
| After a restart | Find the end of the log and carry on after it |
| Export | `dump` prints the log as CSV |
| Clock not set | Say so, and do not log with a wrong time |
| Safety net | A 1 s independent watchdog |

### What you will learn

- Running three devices on one I2C bus with one transfer function.
- Reading and setting the DS3231's clock in BCD, and its "time lost" flag.
- Packing a date and time into 32 bits.
- Designing a record so it never crosses an EEPROM page.
- Finding the end of a log after a power cut, and exporting CSV.
- Keeping a watchdog happy during long jobs.

### Before you start

Module 10 (I2C), especially lessons 10.4 (reading), 10.5 (NACKs and time-outs) and 10.7 (the EEPROM); Module 9 (the USART).

## In simple words

A data logger is a notebook that writes itself. Every few seconds it looks at the clock, reads its sensors, and writes one line. The notebook is the EEPROM, which keeps its contents without power, like the flash in lesson 14.5. When you want the data, the logger reads its notebook back to you, line by line, in a format a spreadsheet understands.

Two things make it trustworthy. Each line has the exact time, so a gap in the data is visible. And when the power comes back after a cut, the logger finds the last line it wrote and carries on after it, instead of starting again and overwriting.

### Words to know

| Word | Meaning |
|---|---|
| Record | One line of the log: time, temperature, light (8 bytes) |
| Time stamp | The date and time of a record |
| BCD | Binary-coded decimal: each decimal digit in 4 bits; the DS3231's format |
| OSF | Oscillator Stop Flag: the DS3231's clock stopped, the time is wrong |
| EEPROM page | 32 bytes that one write may fill; a write past its end wraps around |
| ACK polling | Asking the EEPROM again and again until it answers: its write is done |
| CSV | Comma-separated values, a table as plain text |

## How it works

### The parts

| Part | Address | Job |
|---|---|---|
| DS3231 clock | 0x68 | Date, time, temperature |
| AT24C32 EEPROM (on the DS3231 module) | 0x57 | 4096 bytes of storage |
| BH1750 | 0x23 | Light in lux |
| I2C1 | PB6 = SCL, PB7 = SDA | 100 kHz; the modules carry the pull-ups |
| Serial Monitor | USART1 | Records and commands |

### One function for every transfer

Every I2C exchange here has the same shape: maybe write some bytes (a register number, an EEPROM address, data), then maybe read some bytes. `i2c_xfer(addr, w, nw, r, nr)` does any of them:

| Transfer | nw | nr |
|---|---|---|
| Set the BH1750's mode | 1 (0x10) | 0 |
| Read the time | 1 (register 0) | 7 |
| Read the temperature | 1 (register 0x11) | 2 |
| Read the light | 0 | 2 |
| Read the OSF flag | 1 (register 0x0F) | 1 |
| Write a record | 2 + 8 | 0 |
| Read 4 records | 2 | 32 |

The STM32F1's I2C needs a different ending for 1 byte, 2 bytes and 3 or more (lesson 10.4): the NACK of the last byte must be set up before it arrives. The function picks the right one from `nr`. Every wait has a 5 ms limit and every NACK is caught, so an unplugged module is reported instead of hanging the logger.

### The clock: BCD and OSF

The DS3231 keeps the time in registers 0 to 6 as BCD: 0x59 means 59. `unbcd(v)` gives (v >> 4) × 10 + (v & 15); `bcd()` goes back. Reading 7 bytes at once from register 0 matters: the chip freezes a copy of all of them when the read starts, so the minutes cannot change between reading the seconds and the minutes.

Bit 7 of register 0x0F, **OSF**, is set when the clock's oscillator stopped, for example a module whose battery is flat or missing. Then the time is meaningless. The logger checks it at start and after each command, and refuses to log until someone sets the time; `rtc_set()` writes the 7 registers and clears OSF.

### The record

| Bytes | Field | Example |
|---|---|---|
| 0 to 3 | Time stamp, packed | 2026-12-14 09:30:01 |
| 4 to 5 | Temperature in quarters of a degree (signed) | 100 = 25.00 C |
| 6 to 7 | Light in lux | 340 |

### Worked example: packing the date and time

The six fields need 6 + 4 + 5 + 5 + 6 + 6 = 32 bits:

| Field | Bits | 2026-12-14 09:30:01 |
|---|---|---|
| Year − 2000 | 31:26 | 26 |
| Month | 25:22 | 12 |
| Day | 21:17 | 14 |
| Hour | 16:12 | 9 |
| Minute | 11:6 | 30 |
| Second | 5:0 | 1 |

26 << 26 | 12 << 22 | 14 << 17 | 9 << 12 | 30 << 6 | 1 = 0x6B1C 9781. Unpacking is the reverse: shift and mask. A packed time also sorts correctly as a plain number, and 0xFFFF FFFF is impossible (month 15), so it can mean "empty".

### Pages: why 8 bytes

An AT24C32 write may fill at most one 32-byte page; bytes beyond the page's end wrap round to its start and overwrite what is there. With 8-byte records at addresses 0, 8, 16, ..., every record lies inside one page, so one write always stores a whole record. A 6-byte record would sometimes straddle two pages and silently damage another record.

### Finding the end of the log

A new or cleared EEPROM reads 0xFF everywhere. At start, `find_end()` reads the slots 32 bytes (4 records) at a time and stops at the first time stamp of 0xFFFF FFFF. That slot is where the next record goes. 512 slots take 128 reads, about 0.4 s at 100 kHz, so it reloads the watchdog as it goes.

### Writing safely

After the STOP of a write, the EEPROM spends up to 10 ms storing the bytes and ignores its address meanwhile (NACK). `ee_ready()` sends the address until it gets an ACK: ACK polling, lesson 10.7. A power cut during that time can lose only the record being written; the records before it are untouched, and the half-written slot is either still empty or holds a record with a strange time.

`clear` writes 0xFF over the used slots only, one 32-byte page at a time: 512 records would need 128 page writes, 1 to 2 s with the write cycles, so it too reloads the watchdog after each page.

### Timing the records

Ten times a second the main loop reads the clock. When the seconds change, it counts one more second; after `every` of them it writes a record with the time it just read. The interval follows the DS3231's crystal, not the Blue Pill's HSI, which can drift by 1 %.

### The watchdog and long jobs

A `dump` of 512 records prints about 20 000 characters: almost 2 s at 115 200 baud, longer than the 1 s watchdog. Reloading the watchdog in each loop of `dump`, `clear` and `find_end` keeps it happy without weakening it: if any of them hung, the reloads would stop and the watchdog would reset the chip.

### Where you will see this

Weather stations, cold-chain loggers that travel with food and medicines, greenhouse monitors, building energy surveys. Many record exactly these values into exactly this kind of EEPROM, and export CSV.

## The registers, explained

| Register | How it is used |
|---|---|
| I2C1->CR1 | PE, START, STOP, ACK, POS, SWRST |
| I2C1->CR2 = 8, CCR = 40, TRISE = 9 | 100 kHz at PCLK1 = 8 MHz |
| I2C1->SR1 | SB, ADDR, TXE, RXNE, BTF, AF |
| I2C1->SR2 | read after SR1 to clear ADDR |
| DS3231 0x00 to 0x06 | seconds to year, BCD |
| DS3231 0x0F bit 7 | OSF |
| DS3231 0x11, 0x12 | temperature: whole degrees, then quarters in bits 7:6 |
| BH1750 0x10 | continuous high-resolution mode |
| IWDG KR, PR = 3, RLR = 1249 | 1 s watchdog |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* Project: environment data logger. On I2C1 (SCL PB6, SDA PB7, 100 kHz): a DS3231 module (clock and thermometer at 0x68,
   AT24C32 EEPROM at 0x57) and a BH1750 light sensor at 0x23. Every N seconds (10 at start) one 8-byte record
   (time, temperature, light) goes into the EEPROM: 512 records, kept without power. Commands over USART1 (115200 baud):
   set YYYY-MM-DD HH:MM:SS, every N, dump, clear, ?. A 1 s independent watchdog. 8 MHz HSI, PCLK1 = 8 MHz. */

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void wdg(void) { IWDG->KR = 0xAAAA; }

/* ---------- serial ---------- */
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static void put2(uint32_t v) { putc_('0' + v / 10 % 10); putc_('0' + v % 10); }
static volatile char rx[64];
static volatile uint32_t rx_head, rx_tail;
void USART1_IRQHandler(void) { if (USART1->SR & USART_SR_RXNE) { rx[rx_head % 64u] = (char)USART1->DR; rx_head++; } }

/* ---------- I2C1: one function for every transfer ---------- */
static int wait_sr1(uint32_t flag) {             /* 0: the flag came; 1: NACK; 2: nothing for 5 ms */
    uint32_t t = ms;
    for (;;) { uint32_t s = I2C1->SR1; if (s & flag) return 0; if (s & I2C_SR1_AF) return 1; if (ms - t > 5) return 2; }
}
static void wait_stop(void) { uint32_t t = ms; while ((I2C1->CR1 & I2C_CR1_STOP) && ms - t < 5) { } }
static int fail(int err) {                       /* STOP after an error, clear AF, leave ACK and POS off */
    I2C1->SR1 &= ~I2C_SR1_AF;
    I2C1->CR1 |= I2C_CR1_STOP; wait_stop();
    I2C1->CR1 &= ~(I2C_CR1_POS | I2C_CR1_ACK);
    return err;
}
/* Write nw bytes, then (if nr > 0) repeated START and read nr bytes. 0 when it worked. */
static int i2c_xfer(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr) {
    if (nw) {
        I2C1->CR1 |= I2C_CR1_START; if (wait_sr1(I2C_SR1_SB)) return fail(1);
        I2C1->DR = addr << 1;       if (wait_sr1(I2C_SR1_ADDR)) return fail(2);
        (void)I2C1->SR2;
        for (int i = 0; i < nw; i++) { if (wait_sr1(I2C_SR1_TXE)) return fail(3); I2C1->DR = w[i]; }
        if (wait_sr1(I2C_SR1_BTF)) return fail(4);
        if (!nr) { I2C1->CR1 |= I2C_CR1_STOP; wait_stop(); return 0; }
    }
    if (nr == 2) I2C1->CR1 |= I2C_CR1_ACK | I2C_CR1_POS;   /* the POS method for two bytes */
    else if (nr > 2) I2C1->CR1 |= I2C_CR1_ACK;
    I2C1->CR1 |= I2C_CR1_START; if (wait_sr1(I2C_SR1_SB)) return fail(5);
    I2C1->DR = (addr << 1) | 1;  if (wait_sr1(I2C_SR1_ADDR)) return fail(6);
    if (nr == 1) {                               /* one byte: NACK it before ADDR is cleared, STOP right after */
        (void)I2C1->SR2;
        I2C1->CR1 |= I2C_CR1_STOP;
        if (wait_sr1(I2C_SR1_RXNE)) return fail(7);
        r[0] = (uint8_t)I2C1->DR;
    } else if (nr == 2) {
        (void)I2C1->SR2;
        I2C1->CR1 &= ~I2C_CR1_ACK;
        if (wait_sr1(I2C_SR1_BTF)) return fail(7);
        I2C1->CR1 |= I2C_CR1_STOP;
        r[0] = (uint8_t)I2C1->DR; r[1] = (uint8_t)I2C1->DR;
    } else {                                     /* three or more: stop acknowledging when 3 are left (lesson 10.4) */
        (void)I2C1->SR2;
        int i = 0;
        while (nr - i > 3) { if (wait_sr1(I2C_SR1_RXNE)) return fail(7); r[i++] = (uint8_t)I2C1->DR; }
        if (wait_sr1(I2C_SR1_BTF)) return fail(8);
        I2C1->CR1 &= ~I2C_CR1_ACK;
        r[i++] = (uint8_t)I2C1->DR;
        if (wait_sr1(I2C_SR1_BTF)) return fail(9);
        I2C1->CR1 |= I2C_CR1_STOP;
        r[i++] = (uint8_t)I2C1->DR; r[i++] = (uint8_t)I2C1->DR;
    }
    wait_stop();
    I2C1->CR1 &= ~(I2C_CR1_POS | I2C_CR1_ACK);
    return 0;
}

/* ---------- the DS3231: time in BCD, OSF, temperature ---------- */
#define RTC 0x68
typedef struct { uint8_t y, mo, d, h, mi, s; } when_t;   /* y = year - 2000 */
static uint8_t bcd(uint8_t v) { return (uint8_t)((v / 10) << 4 | v % 10); }
static uint8_t unbcd(uint8_t v) { return (uint8_t)((v >> 4) * 10 + (v & 15)); }

static int rtc_get(when_t *w) {
    const uint8_t reg = 0x00; uint8_t b[7];
    if (i2c_xfer(RTC, &reg, 1, b, 7)) return -1;
    w->s = unbcd(b[0] & 0x7F); w->mi = unbcd(b[1] & 0x7F); w->h = unbcd(b[2] & 0x3F);   /* 24-hour mode */
    w->d = unbcd(b[4] & 0x3F); w->mo = unbcd(b[5] & 0x1F); w->y = unbcd(b[6]);
    return 0;
}
static int rtc_set(const when_t *w) {
    const uint8_t b[8] = { 0x00, bcd(w->s), bcd(w->mi), bcd(w->h), 1, bcd(w->d), bcd(w->mo), bcd(w->y) };
    if (i2c_xfer(RTC, b, 8, 0, 0)) return -1;
    const uint8_t sreg = 0x0F; uint8_t st;
    if (i2c_xfer(RTC, &sreg, 1, &st, 1)) return -1;
    const uint8_t clr[2] = { 0x0F, (uint8_t)(st & ~0x80u) };   /* OSF = 0: the time is valid from now on */
    return i2c_xfer(RTC, clr, 2, 0, 0);
}
static int rtc_lost(void) {                      /* OSF: the oscillator stopped (no battery): the time is not valid */
    const uint8_t sreg = 0x0F; uint8_t st;
    return i2c_xfer(RTC, &sreg, 1, &st, 1) ? 1 : (st & 0x80) != 0;
}
static int rtc_temp_q(int16_t *q) {              /* quarters of a degree */
    const uint8_t reg = 0x11; uint8_t b[2];
    if (i2c_xfer(RTC, &reg, 1, b, 2)) return -1;
    *q = (int16_t)((int8_t)b[0] * 4 + (b[1] >> 6));
    return 0;
}

/* ---------- the BH1750 ---------- */
#define LUX 0x23
static int lux_read(uint16_t *lx) {
    uint8_t b[2];
    if (i2c_xfer(LUX, 0, 0, b, 2)) return -1;
    *lx = (uint16_t)(((b[0] << 8) | b[1]) * 10u / 12u);   /* 1.2 counts per lux */
    return 0;
}

/* ---------- the AT24C32: 4096 bytes, 32-byte pages ---------- */
#define EE 0x57
#define SLOTS 512u                               /* 4096 / 8 */
typedef struct { uint32_t when; int16_t temp_q; uint16_t lux; } record_t;   /* 8 bytes */

static int ee_ready(void) {                      /* ACK polling: NACK while the write cycle runs (up to 10 ms) */
    uint32_t t = ms;
    while (ms - t < 20) {
        I2C1->CR1 |= I2C_CR1_START; if (wait_sr1(I2C_SR1_SB)) return fail(1);
        I2C1->DR = EE << 1;
        if (wait_sr1(I2C_SR1_ADDR) == 0) { (void)I2C1->SR2; I2C1->CR1 |= I2C_CR1_STOP; wait_stop(); return 0; }
        fail(0);
    }
    return -1;
}
static int ee_write(uint16_t mem, const void *data, int n) {   /* n bytes inside one 32-byte page */
    uint8_t b[2 + 32];
    b[0] = (uint8_t)(mem >> 8); b[1] = (uint8_t)mem;
    for (int i = 0; i < n; i++) b[2 + i] = ((const uint8_t *)data)[i];
    if (i2c_xfer(EE, b, 2 + n, 0, 0)) return -1;
    return ee_ready();
}
static int ee_read(uint16_t mem, void *data, int n) {
    const uint8_t a[2] = { (uint8_t)(mem >> 8), (uint8_t)mem };
    return i2c_xfer(EE, a, 2, (uint8_t *)data, n);
}

/* ---------- records ---------- */
static uint32_t pack(const when_t *w) {          /* 6 + 4 + 5 + 5 + 6 + 6 = 32 bits */
    return (uint32_t)w->y << 26 | (uint32_t)w->mo << 22 | (uint32_t)w->d << 17 | (uint32_t)w->h << 12 | (uint32_t)w->mi << 6 | w->s;
}
static void put_when(uint32_t p) {
    puts_("20"); put2(p >> 26); putc_('-'); put2(p >> 22 & 15); putc_('-'); put2(p >> 17 & 31); putc_(' ');
    put2(p >> 12 & 31); putc_(':'); put2(p >> 6 & 63); putc_(':'); put2(p & 63);
}
static void put_temp(int16_t q) {
    int32_t v = q; if (v < 0) { putc_('-'); v = -v; }
    put_uint((uint32_t)v / 4); putc_('.'); put2((uint32_t)(v % 4) * 25);
}
static uint32_t count, every = 10;

static uint32_t find_end(void) {                 /* the first empty slot: a time stamp of 0xFFFFFFFF */
    record_t r[4];
    for (uint32_t s = 0; s < SLOTS; s += 4) {
        if (ee_read((uint16_t)(s * 8), r, 32)) return 0;
        for (uint32_t i = 0; i < 4; i++) if (r[i].when == 0xFFFFFFFFu) return s + i;
        wdg();
    }
    return SLOTS;
}
static void status(void) {
    put_uint(count); puts_(" records in the EEPROM, room for "); put_uint(SLOTS - count);
    puts_(", one every "); put_uint(every); puts_(" s\r\n");
}
static void log_one(const when_t *w) {
    if (count >= SLOTS) return;
    record_t r = { pack(w), 0, 0 };
    if (rtc_temp_q(&r.temp_q)) r.temp_q = -32768;  /* -32768: no reading */
    if (lux_read(&r.lux)) r.lux = 0xFFFF;
    if (ee_write((uint16_t)(count * 8), &r, 8)) { puts_("EEPROM write failed\r\n"); return; }
    count++;
    puts_("record "); put_uint(count); puts_(", "); put_when(r.when); puts_(", "); put_temp(r.temp_q);
    puts_(", "); put_uint(r.lux); puts_("\r\n");
    if (count == SLOTS) puts_("the log is full: dump it, then clear it\r\n");
}
static void dump(void) {
    puts_("n, date and time, temperature C, light lx\r\n");
    for (uint32_t s = 0; s < count; s++) {
        record_t r;
        if (ee_read((uint16_t)(s * 8), &r, 8)) { puts_("EEPROM read failed\r\n"); return; }
        put_uint(s + 1); puts_(", "); put_when(r.when); puts_(", "); put_temp(r.temp_q); puts_(", "); put_uint(r.lux); puts_("\r\n");
        wdg();
    }
}
static void clear(void) {                        /* 0xFF over the used slots, one 32-byte page at a time */
    uint8_t ff[32];
    for (int i = 0; i < 32; i++) ff[i] = 0xFF;
    for (uint32_t a = 0; a < count * 8; a += 32) { if (ee_write((uint16_t)a, ff, 32)) { puts_("EEPROM write failed\r\n"); return; } wdg(); }
    count = 0;
    puts_("log cleared\r\n");
}

/* ---------- commands ---------- */
static int num(const char *s, int n) { int v = 0; for (int i = 0; i < n; i++) { if (s[i] < '0' || s[i] > '9') return -1; v = v * 10 + s[i] - '0'; } return v; }
static int starts(const char *s, const char *w) { while (*w) if (*s++ != *w++) return 0; return 1; }

static void command(const char *s, int len) {
    if (starts(s, "set ") && len == 23 && s[8] == '-' && s[11] == '-' && s[14] == ' ' && s[17] == ':' && s[20] == ':') {
        int y = num(s + 4, 4), mo = num(s + 9, 2), d = num(s + 12, 2), h = num(s + 15, 2), mi = num(s + 18, 2), sec = num(s + 21, 2);
        if (y < 2000 || y > 2063 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || sec > 59 || h < 0 || mi < 0 || sec < 0) {
            puts_("not a valid date and time\r\n"); return;
        }
        when_t w = { (uint8_t)(y - 2000), (uint8_t)mo, (uint8_t)d, (uint8_t)h, (uint8_t)mi, (uint8_t)sec };
        if (rtc_set(&w)) { puts_("the clock does not answer\r\n"); return; }
        puts_("set: "); put_when(pack(&w)); puts_("\r\n");
    } else if (starts(s, "every ")) {
        int v = num(s + 6, len - 6);
        if (v < 1 || v > 3600) { puts_("every: 1 to 3600 s\r\n"); return; }
        every = (uint32_t)v; status();
    } else if (starts(s, "dump") && len == 4) dump();
    else if (starts(s, "clear") && len == 5) clear();
    else if (s[0] == '?' && len == 1) status();
    else puts_("commands: set YYYY-MM-DD HH:MM:SS, every N, dump, clear, ?\r\n");
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE;
    NVIC_EnableIRQ(USART1_IRQn);
    SysTick_Config(8000000 / 1000);
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);   /* the modules have the pull-ups */
    I2C1->CR1 = I2C_CR1_SWRST; I2C1->CR1 = 0;
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9;   /* 100 kHz at PCLK1 = 8 MHz */
    I2C1->CR1 = I2C_CR1_PE;
    IWDG->KR = 0xCCCC; IWDG->KR = 0x5555; IWDG->PR = 3; IWDG->RLR = 1250 - 1;   /* 1 s */
    while (IWDG->SR & (IWDG_SR_PVU | IWDG_SR_RVU)) { }   /* the values reach the LSI domain (lesson 13.3) */
    wdg();

    const uint8_t cont_h = 0x10;
    if (i2c_xfer(LUX, &cont_h, 1, 0, 0)) puts_("light sensor missing\r\n");   /* BH1750: measure all the time, 1 lx */
    count = find_end();
    puts_("data logger: "); status();
    int lost = rtc_lost();
    if (lost) puts_("the clock is not set: type set YYYY-MM-DD HH:MM:SS\r\n");

    char line[32]; int len = 0;
    uint32_t next = 0, since = 0; uint8_t last_s = 0xFF;
    for (;;) {
        if ((int32_t)(ms - next) >= 0) {         /* ten times a second: has the second changed? */
            next = ms + 100;
            when_t w;
            if (!lost && rtc_get(&w) == 0 && w.s != last_s) {
                if (last_s != 0xFF && ++since >= every) { since = 0; log_one(&w); }
                last_s = w.s;
            }
        }
        while (rx_tail != rx_head) {
            char c = rx[rx_tail % 64u]; rx_tail++;
            if (c == '\r' || c == '\n') {
                if (len) { line[len] = 0; command(line, len); len = 0; lost = rtc_lost(); since = 0; }
            } else if (len < (int)sizeof line - 1) line[len++] = c;
        }
        wdg();
    }
}
```

### Line by line

1. `wait_sr1()`, `fail()` and `i2c_xfer()` are the bus: one function, three read endings, no hang.
2. `rtc_get()`, `rtc_set()`, `rtc_lost()` and `rtc_temp_q()` talk to the DS3231; `lux_read()` to the BH1750.
3. `ee_ready()`, `ee_write()` and `ee_read()` handle the EEPROM, with ACK polling after each write.
4. `pack()` and `put_when()` turn a date and time into 32 bits and back into text.
5. `find_end()`, `log_one()`, `dump()` and `clear()` manage the log.
6. `command()` understands `set`, `every`, `dump`, `clear` and `?`.
7. `main()` sets up the USART with its receive interrupt, I2C1 and the watchdog, starts the light sensor, finds the end of the log, checks the clock, then logs when enough seconds have passed and answers commands.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-15-2)

### Build it in steps

1. Read and print the time once a second; set it with a fixed date in the code first.
2. Add the temperature and the light, printing records without storing them.
3. Store records in the EEPROM and add `dump`.
4. Add `find_end()`, then restart the program and check it carries on.
5. Add the other commands and the watchdog.

### Check your result

1. Build and Run: 0 records, and the clock is not set.
2. Type `set 2026-12-14 09:30:00`, then `every 1`: a record each second.
3. Click the light sensor and change the lux: the next records follow.
4. Type `dump`: the CSV table. Copy it into a spreadsheet.
5. Press Stop and Run again. The EEPROM keeps its contents between runs, as the real chip does without power: the logger finds its records and continues after them. The simulated clock starts again with OSF set (like a module without a battery), so the logger asks for the time once more; a real module with its coin cell keeps the time.
6. Type `clear`, then `?`: 0 records.

### Extensions

1. **Keep the interval.** Store `every` in the EEPROM's last page, so a restart keeps it.
2. **Minimum, maximum, average.** Add a command that goes through the log and prints the lowest, highest and average temperature.
3. **A ring log.** When the EEPROM is full, start again at slot 0 and overwrite the oldest record; at start, find the end by the newest time stamp instead of the first empty slot.
4. **Sleep between records.** Use the DS3231's alarm on its SQW pin to wake the Blue Pill from Stop mode (lesson 13.5) once a minute: a logger on batteries.

## Mistakes the simulator catches

- **No ACK polling.** Remove the `ee_ready()` call and `clear` a log of 10 records: "EEPROM write failed", because the second page write starts while the EEPROM is still busy with the first and gets a NACK.
- **The last byte acknowledged.** Set ACK for a one-byte read too: "I2C1: the last byte before the STOP was acknowledged (ACK = 1). A master receiver must answer the last byte with a NACK ..."
- **Logging with a lost time.** Remove the OSF check: the first records carry whatever time the stopped clock shows. The simulator cannot know your data is wrong; only the OSF check can.

## Check yourself

1. Why read the 7 time registers in one transfer instead of one at a time?
2. What does OSF mean, and what does the logger do about it?
3. Pack 2027-01-05 18:45:30 into 32 bits (as fields).
4. Why are the records 8 bytes, at addresses that are multiples of 8?
5. How does the logger find the end of the log after a power cut?
6. Why does `dump` reload the watchdog in its loop, and why is that not cheating?

### Answers

1. The chip copies all of them when the read starts, so they belong to the same second; separate reads around 09:59:59 could give 10:59 or 09:00.
2. The clock's oscillator stopped, so the time is wrong; the logger says so and logs nothing until the time is set.
3. Year 27, month 1, day 5, hour 18, minute 45, second 30: 27 << 26 | 1 << 22 | 5 << 17 | 18 << 12 | 45 << 6 | 30.
4. So that no record crosses a 32-byte page: a write past the end of a page wraps round and overwrites its start.
5. It reads the slots in order and stops at the first time stamp of 0xFFFF FFFF.
6. A full dump takes about 2 s, longer than the 1 s watchdog; each reload comes from work that is really progressing, and if the loop hung, the reloads would stop.
