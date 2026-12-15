---
id: stm32-blue-pill-14-1
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 100ms; expect serial "page erased in 20 ms\r\nafter the erase: 0xFFFF 0xFFFF 0xFFFF 0xFFFF\r\n4 half-words programmed in"; expect serial "after programming: 0x1234 0xABCD 0x0000 0xBEEF"
tested: 2026-12-15
seo_title: Programming the STM32F103 flash from your own code: FPEC unlock keys, page erase, half-word programming, BSY, EOP and PGERR, timing and endurance
description: How an STM32 Blue Pill program writes into its own flash memory. Flash cells can only go from 1 to 0, so a page of 1 KB is erased first (to 0xFF), then half-words are programmed. The FPEC registers KEYR, CR (PER, PG, STRT, LOCK), AR and SR (BSY, EOP, PGERR, WRPRTERR), the unlock sequence, why the CPU stalls during programming, measured times (20 ms per page, about 55 µs per half-word), the flash size register and the 10 000-cycle endurance.
---
# Writing the flash: unlock, erase, program

## What you will build

A program that writes into its own flash memory. It finds the last 1 KB page of the 64 KB flash, far away from its own code, erases it, programs four 16-bit values into it, and reads them back:

```text
flash: 64 KB in pages of 1 KB; using the last page at 0x0800FC00
page erased in 20 ms
after the erase: 0xFFFF 0xFFFF 0xFFFF 0xFFFF
4 half-words programmed in 231 us
after programming: 0x1234 0xABCD 0x0000 0xBEEF
```

Flash is where the program lives, but it can also keep data that must survive a power cut without a battery: settings, calibration values, logs. Writing it is not like writing RAM: it has to be erased in pages, programmed in half-words, and unlocked first.

### What you will learn

- How flash memory differs from RAM: erase to 1s, program to 0s.
- The flash interface (FPEC) and its unlock keys.
- Erasing a page and programming half-words, step by step.
- What BSY, EOP, PGERR and WRPRTERR mean.
- How long it takes, what the CPU does meanwhile, and how many times flash can be rewritten.

### Before you start

Lesson 3.4 (flash wait states) and lesson 13.1 (memory that survives resets).

## In simple words

> A flash page is like a page of a notebook written in pen. Writing can only turn blank (1) into ink (0). To change something back, you must tear out the whole page and start a new one: an erase.

So writing flash is always two steps. **Erase** a whole page: every byte becomes 0xFF. Then **program**: each 16-bit half-word can be written once, turning some of its 1 bits into 0s. Programming a half-word that is not blank (not 0xFFFF) fails. To change one value, the whole page is erased and rewritten.

Because a bad write could destroy the program itself, the flash interface is locked after every reset. Two magic keys written in the right order unlock it.

### Words to know

| Word | Meaning |
|---|---|
| FPEC | Flash Program and Erase Controller: the flash's control registers |
| Page | The smallest erasable block: 1 KB on the STM32F103C8 |
| Half-word | 16 bits: the unit of programming |
| KEYR | The key register: 0x45670123, then 0xCDEF89AB |
| BSY | SR bit 0: an erase or program is in progress |
| EOP | SR bit 5: end of operation |
| PGERR | SR bit 2: programming error (the half-word was not erased) |
| Endurance | How many erase cycles a page survives: 10 000 (data sheet) |

## How it works

### Erase, then program

```flow
@caption The two operations: an erase sets a whole page to 0xFF; programming writes one half-word that must read 0xFFFF
unlock[KEYR: two keys\nLOCK = 0] -> erase[CR.PER = 1, AR = page,\nCR.STRT = 1: about 20 ms]
erase -> prog[CR.PG = 1, write a half-word:\nabout 52 µs each]
prog -> prog
prog -> lock[CR.LOCK = 1]
```

| Step | Register writes | Wait |
|---|---|---|
| Unlock | KEYR = 0x45670123, KEYR = 0xCDEF89AB | none |
| Erase a page | CR.PER = 1; AR = an address in the page; CR.STRT = 1 | BSY = 0 (about 20 ms) |
| Program | CR.PG = 1; a 16-bit store to the address | BSY = 0 (about 52 µs) |
| Finish | CR.PER or PG back to 0; CR.LOCK = 1 | |

A wrong key locks the FPEC until the next reset: a program gone wild cannot unlock it by trying values.

### Only half-words

The STM32F1's flash is programmed 16 bits at a time. A 32-bit store with PG = 1 is not two programmings; the reference manual allows only half-word writes. A store to flash **without** PG is ignored. To store a 32-bit value, program its two halves at consecutive even addresses.

### The CPU waits

The program runs from flash. While the flash is busy erasing or programming, it cannot be read, so the CPU stalls at its next instruction fetch: about 20 ms frozen for an erase, interrupts included. For a product that must react quickly, erase at a calm moment, or keep everything that must go on running (the flash routine, the interrupt handlers and the vector table) in RAM, which is an advanced linker job.

### Measured times

| Operation | Data sheet | Here |
|---|---|---|
| Page erase | 20 to 40 ms | 20 ms |
| Half-word program | 40 to 70 µs (52.5 typical) | about 58 µs with the loop |
| Mass erase (all 64 KB) | 20 to 40 ms | |

### Which page to use

The program starts at 0x0800 0000 and grows upward. The last page (0x0800 FC00 to 0x0800 FFFF) is safe as long as the program is smaller than 63 KB; the linker's map shows the real size. The flash size register at 0x1FFF F7E0 holds the size in KB, so the code finds the last page on any chip of the family. Many Blue Pills actually carry a 128 KB chip that reports 64 KB; only the reported 64 KB are guaranteed.

### How often?

| Property | Data sheet |
|---|---|
| Endurance | 10 000 erase cycles per page (at least) |
| Data retention | 20 years (at 55 °C, after 1 000 cycles) |

10 000 erases is plenty for settings changed by a user, but far too few for a value logged every minute (7 days). Lesson 14.5 shows how to spread the writes over a page.

## The registers, explained

### FLASH_CR

```bits
FLASH_CR
7 LOCK = 1 locked (set it again when done)
6 STRT = 0 start an erase
2 MER = 0 mass erase
1 PER = 0 page erase
0 PG = 0 programming
```

### FLASH_SR

```bits
FLASH_SR
5 EOP = 0 end of operation (write 1 to clear)
4 WRPRTERR = 0 the page is write-protected
2 PGERR = 0 the half-word was not erased
0 BSY = 0 busy
```

| Register | Address | Meaning |
|---|---|---|
| FLASH_KEYR | 0x4002 2004 | unlock keys |
| FLASH_SR | 0x4002 200C | status |
| FLASH_CR | 0x4002 2010 | control |
| FLASH_AR | 0x4002 2014 | page address for an erase |
| Flash size | 0x1FFF F7E0 | size in KB (16 bits) |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static void uart_hex(uint32_t v, int digits) { uart_puts("0x"); for (int s = (digits - 1) * 4; s >= 0; s -= 4) uart_putc("0123456789ABCDEF"[(v >> s) & 15]); }

#define FLASH_SIZE_KB (*(const volatile uint16_t *)0x1FFFF7E0)   /* written at the factory: 64 on the Blue Pill's chip */
#define PAGE 1024u

static void flash_unlock(void) {
    if (FLASH->CR & FLASH_CR_LOCK) {
        FLASH->KEYR = 0x45670123;                    /* the two keys, in this order (PM0075 2.3.1) */
        FLASH->KEYR = 0xCDEF89AB;
    }
}
static void flash_lock(void) { FLASH->CR |= FLASH_CR_LOCK; }

static int flash_wait(void) {                        /* wait until the operation is over; 0 = success */
    while (FLASH->SR & FLASH_SR_BSY) { }
    uint32_t sr = FLASH->SR;
    FLASH->SR = FLASH_SR_EOP | FLASH_SR_PGERR | FLASH_SR_WRPRTERR;   /* clear the flags (write 1) */
    return (sr & (FLASH_SR_PGERR | FLASH_SR_WRPRTERR)) ? -1 : 0;
}

static int flash_erase_page(uint32_t addr) {
    FLASH->CR |= FLASH_CR_PER;                       /* page erase */
    FLASH->AR = addr;                                /* any address inside the page */
    FLASH->CR |= FLASH_CR_STRT;
    int r = flash_wait();
    FLASH->CR &= ~FLASH_CR_PER;
    return r;
}

static int flash_program(uint32_t addr, uint16_t v) {   /* one half-word, at an even address that reads 0xFFFF */
    FLASH->CR |= FLASH_CR_PG;
    *(volatile uint16_t *)addr = v;                  /* with PG = 1, this store programs the flash */
    int r = flash_wait();
    FLASH->CR &= ~FLASH_CR_PG;
    return r;
}

static void dump(const char *what, uint32_t addr) {
    uart_puts(what);
    for (int i = 0; i < 4; i++) { uart_putc(' '); uart_hex(*(const volatile uint16_t *)(addr + 2 * i), 4); }
    uart_puts("\r\n");
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;

    uint32_t kb = FLASH_SIZE_KB;
    uint32_t last = 0x08000000u + kb * 1024u - PAGE; /* the last page: far from the program at the start of the flash */
    uart_puts("flash: "); uart_uint(kb); uart_puts(" KB in pages of 1 KB; using the last page at "); uart_hex(last, 8); uart_puts("\r\n");

    flash_unlock();
    uint32_t t = DWT->CYCCNT;
    int r = flash_erase_page(last);
    uint32_t erase_us = (DWT->CYCCNT - t) / 8u;
    uart_puts("page erased in "); uart_uint(erase_us / 1000); uart_puts(" ms"); uart_puts(r ? " (error)\r\n" : "\r\n");
    dump("after the erase:", last);

    static const uint16_t data[4] = { 0x1234, 0xABCD, 0x0000, 0xBEEF };
    t = DWT->CYCCNT;
    for (int i = 0; i < 4; i++) r |= flash_program(last + 2 * i, data[i]);
    uint32_t prog_us = (DWT->CYCCNT - t) / 8u;
    flash_lock();                                    /* lock again: a runaway program cannot change the flash by accident */
    uart_puts("4 half-words programmed in "); uart_uint(prog_us); uart_puts(" us"); uart_puts(r ? " (error)\r\n" : "\r\n");
    dump("after programming:", last);
    for (;;) { }
}
```

### Line by line

1. `flash_unlock()` writes the two keys if LOCK is set; `flash_lock()` sets LOCK again.
2. `flash_wait()` waits for BSY to clear, reads the result, and clears EOP, PGERR and WRPRTERR by writing 1.
3. `flash_erase_page()` sets PER, writes the page address into AR, sets STRT, waits, and clears PER.
4. `flash_program()` sets PG, does one 16-bit store, waits, and clears PG.
5. `main` reads the flash size, picks the last page, erases it and programs four half-words, timing both with the DWT counter.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-14-1)

### Step by step

1. Build and Run: the page is erased, then programmed.
2. Note that 0x0000 can be programmed too: turning every bit to 0 is always allowed.
3. Each new Run loads the program again, which, like a real programmer, starts from a freshly written flash.

### Experiments

- **Program twice.** Program 0x5555 over 0x1234 without erasing: PGERR, and the simulator explains that the half-word is not erased.
- **Forget PG.** Write a half-word without PG: the write is ignored and the flash still reads 0xFFFF there, just as on the chip.
- **A 32-bit store.** With PG = 1, write a `uint32_t` instead of a `uint16_t`: nothing is programmed, and the simulator says only half-word writes work.
- **A wrong key.** Write 0x12345678 to KEYR: the FPEC stays locked until the next reset.
- **Count the frozen ticks.** Start SysTick at 1 ms (LOAD = 7999, CTRL = 7) with a handler that counts, and read the count before and after the erase. It grows by **1**, not 20: no interrupt ran during the 20 ms, and the one tick that became pending ran just after.

## Mistakes the simulator catches

- **Programming a half-word that is not erased.** "FLASH: programming 0x... failed (PGERR): the half-word is not erased (reads 0x...). Erase its page first."
- **A byte or word store while PG = 1.** "FLASH: with PG = 1 only half-word (16-bit) writes program the flash (PM0075 2.3.3); this 32-bit write was ignored."
- **CR written while locked.** "FLASH->CR is locked (LOCK = 1): unlock it with the two keys in FLASH->KEYR first."
- **A wrong key.** "FLASH: a wrong key was written to FLASH->KEYR: the FPEC stays locked until the next reset (PM0075 2.3.1)."

## Check yourself

1. Why must a page be erased before it is programmed again?
2. Which two values unlock the FPEC, and what happens with a wrong one?
3. How do you store a 32-bit value in flash?
4. Why does the CPU stop for 20 ms during a page erase?
5. Which address is the last page of a 64 KB STM32F103, and why use it?
6. A setting is saved every 10 minutes in the same page. How long does the page last?

### Answers

1. Programming can only change 1s into 0s; only an erase sets bits back to 1.
2. 0x45670123 then 0xCDEF89AB. A wrong key locks the FPEC until the next reset.
3. As two half-words at consecutive even addresses, each programmed with PG = 1.
4. The CPU fetches its instructions from the flash, which cannot be read while it is being erased.
5. 0x0800 FC00: the end of the flash, furthest from the program, which starts at 0x0800 0000.
6. 10 000 erases × 10 minutes = 100 000 minutes, about 70 days: too short; spread the writes (lesson 14.5).
