---
id: stm32-blue-pill-14-5
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PA5 yellow
test: run 5ms; run 100ms; expect serial "no saved settings: using the defaults\r\nperiod 500 ms, boot 1\r\nswitching to page 0x0800F800 (erased it first)\r\nsaved as record 1 (page 0x0800F800, slot 0)"; type "p 200\r"; type "save\r"; run 50ms; expect serial "saved as record 2 (page 0x0800F800, slot 1)"; type "reboot\r"; run 100ms; expect serial "found record 2 at 0x0800F810\r\nperiod 200 ms, boot 2\r\nsaved as record 3"; type "repeat 70\r"; run 600ms; expect serial "saved as record 64 (page 0x0800F800, slot 63)\r\nswitching to page 0x0800FC00 (erased it first)\r\nsaved as record 65 (page 0x0800FC00, slot 0)"; reset; mark; run 100ms; expect serial "found record 73 at 0x0800FC80\r\nperiod 200 ms, boot 3"; mark; run 1000ms; expect period PA5 200ms 5%
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: save settings in flash without an EEPROM, with CRC-checked records, two pages, wear levelling and power-loss safety
description: Module 14 lab. Keep a blink period and a boot counter in the last two flash pages of the STM32F103. Each save appends a 16-byte record with a sequence number and a CRC from the CRC unit; start-up picks the newest valid record; a full page switches to the other one. One erase per 64 saves, and a power cut never loses the last good settings. Commands over the Serial Monitor.
---
# Lab: settings saved in flash

## What you will build

A blinking LED whose settings survive a power cut, stored in the chip's own flash, with no EEPROM. Over the Serial Monitor you can change the blink period, save it, and restart the chip; the program also counts its own starts:

```text
no saved settings: using the defaults
period 500 ms, boot 1
switching to page 0x0800F800 (erased it first)
saved as record 1 (page 0x0800F800, slot 0)
> p 200
period 200 ms (type save to keep it)
> save
saved as record 2 (page 0x0800F800, slot 1)
> reboot
rebooting
found record 2 at 0x0800F810
period 200 ms, boot 2
saved as record 3 (page 0x0800F800, slot 2)
```

(The lines starting with ">" are what you type.) After the reboot the LED blinks at 200 ms: the setting came back from flash.

### What you will learn

- Why settings are not simply rewritten in place.
- Records with a sequence number and a CRC.
- Finding the newest valid record at start-up.
- Two pages: wear levelling and safety against a power cut.
- Receiving commands without losing characters.

### Before you start

Lessons 14.1 (writing the flash) and 14.4 (the CRC unit), and lesson 9.4 (receiving with interrupts).

## In simple words

> Instead of erasing and rewriting the settings every time, the program writes each new version **after** the previous one, like lines in a diary. To know the current settings, it reads the last valid line. Only when the page is full does it turn to a fresh page.

This has three advantages. An erase happens once every 64 saves instead of every time, so the flash lasts 64 times longer. The old line stays until the new one is complete, so a power cut in the middle never leaves the chip with no settings. And every line carries its own CRC, so a half-written or damaged line is simply skipped.

### Words to know

| Word | Meaning |
|---|---|
| Record | One saved copy of the settings: 16 bytes |
| Slot | A place for one record: 64 slots in a 1 KB page |
| Sequence number | Grows by 1 at each save: the highest is the newest |
| Wear levelling | Spreading writes so no page is erased too often |
| Blank | Erased: every byte 0xFF |

## How it works

### The record

| Offset | Field | Size |
|---|---|---|
| 0 | magic = 0x5E77 | 2 bytes |
| 2 | seq | 2 bytes |
| 4 | period_ms | 2 bytes |
| 6 | boots | 2 bytes |
| 8 | spare (0) | 4 bytes |
| 12 | CRC of bytes 0 to 11 | 4 bytes |

16 bytes are 8 half-words: 8 programming steps, about 0.5 ms. The **magic** number tells a record from random data; the **CRC** (from the CRC unit, lesson 14.4) catches a record cut short or damaged; **spare** leaves room for a new setting later without changing the layout.

### The two pages

```flow
@caption Each save goes into the next blank slot; a full page sends the next save to the other page, erased first
boot[start: scan both pages,\nkeep the newest valid record] -> use[use its settings]
use -> save{next slot\nin this page?}
save -> write[program the record\nin the next slot]
save -> other[erase the other page,\nwrite into its slot 0]
write -> use
other -> use
```

The pages are the last two of the 64 KB flash: page A at 0x0800 F800 and page B at 0x0800 FC00, far from the program. With 64 slots per page, the 64th save fills page A; the 65th erases page B and goes into its slot 0. Page A keeps its old records until the program comes back to it, 64 saves later.

### Finding the newest record

At start-up `load()` reads both pages slot by slot:

| Slot content | Meaning | What `load()` does |
|---|---|---|
| all 0xFF | blank: nothing after it either | stop this page |
| magic and CRC correct | a good record | keep it if its seq is the highest so far |
| anything else | a record cut by a power loss, or damaged | skip it |

The newest record gives the settings, and the slot after it is where the next save goes. If that slot is not blank (a half-written record), the next save moves to the other page.

Sequence numbers are 16 bits and wrap around after 65 535 saves. Comparing them as `(int16_t)(a - b) > 0` still finds the newer one across the wrap, as long as the records in flash are fewer than 32 768 apart, and there are at most 128.

### What a power cut does

| Power lost while... | After restart |
|---|---|
| programming a record | the half record fails its CRC; the previous record is used |
| erasing the other page | that page is garbage or blank; the current page still has the newest record |
| doing nothing | nothing lost, of course |

In every case the chip starts with the last settings that were completely saved.

### How long it lasts

| Design | Erases per save | Saves before 10 000 erases |
|---|---|---|
| erase and rewrite one page every time | 1 | 10 000 |
| 64 records per page, one page | 1/64 | 640 000 |
| 64 records per page, two pages (this lab) | 1/128 per page | 1 280 000 |

This program saves at every start (the boot counter), so 1.28 million starts.

### Commands without lost characters

A character arrives every 87 µs at 115 200 baud, but printing a line takes several milliseconds. Reading the USART only in the main loop loses characters typed during that time (an overrun). Here the RXNE interrupt puts every character in a 64-byte ring, and the main loop takes them out when it is free (lesson 9.4). During a page erase the CPU stops for 20 ms, interrupts included, so characters typed at that exact moment can still be lost; in this program a save only happens on a command, when nobody is typing.

## The registers, explained

| Register | Used for |
|---|---|
| FLASH->KEYR, CR (PER, PG, STRT, LOCK), AR, SR (BSY, EOP, PGERR) | erase and program (lesson 14.1) |
| CRC->CR, DR, RCC->AHBENR.CRCEN | the record's CRC (lesson 14.4) |
| USART1->CR1 (UE, TE, RE, RXNEIE), SR (RXNE, TC), DR | commands and messages |
| NVIC_SystemReset() | the reboot command: a reset that keeps the flash |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* ---------- serial ---------- */
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static void uart_hex(uint32_t v) { uart_puts("0x"); for (int s = 28; s >= 0; s -= 4) uart_putc("0123456789ABCDEF"[(v >> s) & 15]); }

/* ---------- flash (lesson 14.1) ---------- */
static void flash_unlock(void) { if (FLASH->CR & FLASH_CR_LOCK) { FLASH->KEYR = 0x45670123; FLASH->KEYR = 0xCDEF89AB; } }
static void flash_lock(void) { FLASH->CR |= FLASH_CR_LOCK; }
static int flash_wait(void) {
    while (FLASH->SR & FLASH_SR_BSY) { }
    uint32_t sr = FLASH->SR;
    FLASH->SR = FLASH_SR_EOP | FLASH_SR_PGERR | FLASH_SR_WRPRTERR;
    return (sr & (FLASH_SR_PGERR | FLASH_SR_WRPRTERR)) ? -1 : 0;
}
static int flash_erase_page(uint32_t addr) {
    FLASH->CR |= FLASH_CR_PER; FLASH->AR = addr; FLASH->CR |= FLASH_CR_STRT;
    int r = flash_wait(); FLASH->CR &= ~FLASH_CR_PER; return r;
}
static int flash_program(uint32_t addr, uint16_t v) {
    FLASH->CR |= FLASH_CR_PG; *(volatile uint16_t *)addr = v;
    int r = flash_wait(); FLASH->CR &= ~FLASH_CR_PG; return r;
}

/* ---------- the settings and their record ---------- */
typedef struct {                 /* 16 bytes: 8 half-words, 64 records per 1 KB page */
    uint16_t magic;              /* 0x5E77: "this is a settings record" */
    uint16_t seq;                /* 1, 2, 3...: the newest record has the highest number */
    uint16_t period_ms;          /* the settings themselves */
    uint16_t boots;
    uint32_t spare;              /* room for one more setting later (0 for now) */
    uint32_t crc;                /* CRC unit over the first 12 bytes */
} record_t;

#define MAGIC   0x5E77u
#define PAGE_A  0x0800F800u      /* the last two 1 KB pages of the 64 KB flash */
#define PAGE_B  0x0800FC00u
#define SLOTS   (1024u / sizeof(record_t))

static uint32_t record_crc(const record_t *r) {
    CRC->CR = CRC_CR_RESET;
    const uint32_t *w = (const uint32_t *)r;
    CRC->DR = w[0]; CRC->DR = w[1]; CRC->DR = w[2];
    return CRC->DR;
}
static int slot_blank(const record_t *r) {
    const uint32_t *w = (const uint32_t *)r;
    return w[0] == 0xFFFFFFFFu && w[1] == 0xFFFFFFFFu && w[2] == 0xFFFFFFFFu && w[3] == 0xFFFFFFFFu;
}
static int slot_valid(const record_t *r) { return r->magic == MAGIC && r->crc == record_crc(r); }

static record_t cur;             /* the settings in RAM */
static uint32_t next_addr;       /* where the next record goes (0 = the current page is full) */
static uint32_t cur_page;        /* the page that holds the newest record */
static uint32_t erases;

/* Find the newest valid record in both pages. Returns its address, or 0. */
static uint32_t load(void) {
    uint32_t best = 0; uint16_t best_seq = 0;
    const uint32_t pages[2] = { PAGE_A, PAGE_B };
    for (int p = 0; p < 2; p++)
        for (uint32_t s = 0; s < SLOTS; s++) {
            const record_t *r = (const record_t *)(pages[p] + s * sizeof(record_t));
            if (slot_blank(r)) break;                        /* records are written in order: the rest is empty */
            if (!slot_valid(r)) continue;                    /* half-written or damaged: skip it */
            if (!best || (int16_t)(r->seq - best_seq) > 0) { best = (uint32_t)r; best_seq = r->seq; }
        }
    if (best) {
        cur = *(const record_t *)best;
        cur_page = best & ~1023u;
        next_addr = best + sizeof(record_t);
        if (next_addr == cur_page + 1024u) next_addr = 0;    /* that page is full */
        if (next_addr && !slot_blank((const record_t *)next_addr)) next_addr = 0;
    }
    return best;
}

/* Write the settings as a new record. */
static int save(void) {
    flash_unlock();
    if (!next_addr) {                                        /* page full (or nothing saved yet): use the other page */
        uint32_t other = (cur_page == PAGE_A) ? PAGE_B : PAGE_A;
        if (flash_erase_page(other)) { flash_lock(); return -1; }
        erases++;
        uart_puts("switching to page "); uart_hex(other); uart_puts(" (erased it first)\r\n");
        cur_page = other; next_addr = other;
    }
    cur.magic = MAGIC; cur.seq++; cur.spare = 0;
    cur.crc = record_crc(&cur);
    const uint16_t *h = (const uint16_t *)&cur;
    int r = 0;
    for (uint32_t i = 0; i < sizeof(record_t) / 2; i++) r |= flash_program(next_addr + 2 * i, h[i]);
    flash_lock();
    uint32_t slot = (next_addr - cur_page) / sizeof(record_t);
    next_addr += sizeof(record_t);
    if (next_addr == cur_page + 1024u) next_addr = 0;
    if (r) return -1;
    uart_puts("saved as record "); uart_uint(cur.seq); uart_puts(" (page "); uart_hex(cur_page);
    uart_puts(", slot "); uart_uint(slot); uart_puts(")\r\n");
    return 0;
}

static void show(void) {
    uart_puts("period "); uart_uint(cur.period_ms); uart_puts(" ms, boot "); uart_uint(cur.boots); uart_puts("\r\n");
}

/* ---------- received characters: the RXNE interrupt puts them in a ring, so none is lost while we print ---------- */
static volatile char rx[64];
static volatile uint32_t rx_head, rx_tail;
void USART1_IRQHandler(void) {
    if (USART1->SR & USART_SR_RXNE) { rx[rx_head % 64u] = (char)USART1->DR; rx_head++; }
}

/* ---------- time and the LED ---------- */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

/* ---------- commands: "p 250", "save", "show", "reboot", "repeat 70" ---------- */
static uint32_t number(const char *s) { uint32_t v = 0; while (*s == ' ') s++; while (*s >= '0' && *s <= '9') v = v * 10 + (uint32_t)(*s++ - '0'); return v; }
static int starts(const char *s, const char *w) { while (*w) if (*s++ != *w++) return 0; return 1; }

static void command(const char *s) {
    if (starts(s, "p ")) {
        uint32_t v = number(s + 2);
        if (v < 50 || v > 5000) { uart_puts("period must be 50 to 5000 ms\r\n"); return; }
        cur.period_ms = (uint16_t)v;
        uart_puts("period "); uart_uint(v); uart_puts(" ms (type save to keep it)\r\n");
    } else if (starts(s, "save")) {
        if (save()) uart_puts("save FAILED\r\n");
    } else if (starts(s, "show")) {
        show();
        uart_puts("newest record "); uart_uint(cur.seq); uart_puts(", page erases this run "); uart_uint(erases); uart_puts("\r\n");
    } else if (starts(s, "repeat ")) {               /* save many times: watch the pages switch */
        uint32_t n = number(s + 7);
        for (uint32_t i = 0; i < n; i++) if (save()) { uart_puts("save FAILED\r\n"); break; }
    } else if (starts(s, "reboot")) {
        uart_puts("rebooting\r\n");
        while (!(USART1->SR & USART_SR_TC)) { }
        NVIC_SystemReset();
    } else uart_puts("commands: p <ms>, save, show, repeat <n>, reboot\r\n");
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    RCC->AHBENR |= RCC_AHBENR_CRCEN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    gpio_cfg(GPIOA, 10, GPIO_IN_FLOATING);
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE;
    NVIC_EnableIRQ(USART1_IRQn);
    SysTick_Config(8000000 / 1000);

    uint32_t at = load();
    if (at) {
        uart_puts("found record "); uart_uint(cur.seq); uart_puts(" at "); uart_hex(at); uart_puts("\r\n");
    } else {
        uart_puts("no saved settings: using the defaults\r\n");
        cur.seq = 0; cur.period_ms = 500; cur.boots = 0;
        cur_page = PAGE_B; next_addr = 0;                    /* the first save erases page A and starts there */
    }
    cur.boots++;
    show();
    save();                                                  /* the boot count is a setting too */

    char line[24]; uint32_t n = 0, last = 0;
    for (;;) {
        if (ms - last >= cur.period_ms / 2u) { last = ms; GPIOA->ODR ^= 1u << 5; }
        if (rx_tail != rx_head) {
            char c = rx[rx_tail % 64u]; rx_tail++;
            if (c == '\r' || c == '\n') { if (n) { line[n] = 0; command(line); n = 0; } }
            else if (n < sizeof line - 1) line[n++] = c;
        }
    }
}
```

### Line by line

1. The flash functions are those of lesson 14.1.
2. `record_crc()` feeds the first three words of a record to the CRC unit.
3. `slot_blank()` and `slot_valid()` classify a slot.
4. `load()` scans both pages and keeps the record with the highest sequence number; it also works out where the next record goes.
5. `save()` switches page when needed (erasing the other page first), fills in magic, seq and CRC, and programs the 8 half-words.
6. `command()` understands `p <ms>`, `save`, `show`, `repeat <n>` and `reboot`.
7. `main()` loads the settings (or takes the defaults), counts the boot, saves, then blinks the LED and handles commands.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-14-5)

In the simulator, a new Run loads the program into a freshly erased flash, like a programmer that erases the chip. Use the `reboot` command to restart the program without reloading it, as a power cut would.

### Step by step

1. Build and Run: no saved settings; record 1 is written.
2. Type `p 200`, then `save`: record 2.
3. Type `reboot`: record 2 is found at 0x0800 F810 (slot 1), the LED blinks at 200 ms, boot 2.
4. Type `repeat 70`: 70 more saves. After record 64 fills page A, the program erases page B and continues there with record 65.
5. Type `show`: newest record 73, and one page erase in this run for all those saves.
6. Type `reboot` again: record 73 is found at 0x0800 FC80 (page B, slot 8), and the boot count is 3.

### Experiments

- **Damage a record.** Add a command that programs 0x0000 over the period of the newest record (programming 0 is always allowed) and reboot: the record fails its CRC, the previous one is loaded, and the next save moves to the other page.
- **Drop the CRC check.** Make `slot_valid()` check only the magic number and damage a record again: the program loads a period of 0 and the LED toggles as fast as the loop runs. That is what a CRC prevents.
- **Overrun.** Read RXNE in the main loop instead of the interrupt and type `p 200` then `save` quickly: the simulator reports a USART1 overrun and `save` is lost.
- **A new setting.** Use `spare` for a second LED's period. Old records still load (spare was 0), so no settings are lost by the update.

## Mistakes the simulator catches

- **Programming a slot that is not blank.** "FLASH: programming 0x... failed (PGERR): the half-word is not erased (reads 0x...). Erase its page first." It happens if the next slot is computed wrongly.
- **Forgetting to unlock.** "FLASH->CR is locked (LOCK = 1): unlock it with the two keys in FLASH->KEYR first."
- **The CRC unit without its clock.** "The CRC unit was written while its clock is off: set RCC->AHBENR bit 6 (CRCEN) first. Until then it ignores writes and reads 0."
- **Reading commands too slowly.** "USART1 overrun: a character arrived before the previous one was read from DR (SR.ORE is set): it is lost, as on the chip."

## Check yourself

1. Why does the program not erase the page and rewrite the settings at every save?
2. What are the magic number and the CRC each for?
3. How does `load()` know where the records of a page end?
4. Power is lost while a record is half programmed. What happens at the next start?
5. Why is the other page erased before the first record goes into it, and not when the current page is full?
6. How many saves can this design make before a page reaches 10 000 erases?

### Answers

1. An erase every time would wear the page out after 10 000 saves, and a power cut between the erase and the rewrite would lose everything.
2. The magic number tells a record from other data; the CRC detects a record that is incomplete or damaged.
3. The first blank slot (all 0xFF): records are always written in order.
4. The half record fails its CRC and is skipped; the previous record is used, and the next save goes to the other page.
5. Erasing only when a new record is about to be written means the current page, with the newest good record, is never erased while it is the only copy.
6. 1 280 000: each page is erased once every 128 saves.
