---
id: stm32-blue-pill-14-2
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 50ms; expect serial "RDP   0xA5 (complement ok)"; expect serial "FLASH_OBR  = 0x03FFFFFC\r\nFLASH_WRPR = 0xFFFFFFFF\r\nread protection: off\r\nwatchdog: started by software"; expect serial "write protection: none"
tested: 2026-12-15
seo_title: STM32F103 option bytes explained: read protection (RDP 0xA5), hardware watchdog, reset on Stop and Standby, user data bytes, write protection, FLASH_OBR and FLASH_WRPR
description: The 16 option bytes of the STM32 Blue Pill at 0x1FFFF800, each stored with its complement. How the chip loads them into FLASH_OBR and FLASH_WRPR at reset, what read protection does (and why removing it erases the whole flash), the USER bits (hardware watchdog, nRST_STOP, nRST_STDBY), the two user data bytes, write protection in 4 KB groups, and the OPTKEYR / OPTER / OPTPG procedure to change them.
---
# Option bytes and read protection

## What you will build

A program that reads the chip's **option bytes**, the few settings stored in a separate corner of the flash that the chip reads at every reset. It prints them raw, checks each one against its complement, and explains what they mean:

```text
option bytes at 0x1FFFF800:
RDP   0xA5 (complement ok)
USER  0xFF (complement ok)
Data0 0xFF (complement ok)
...
FLASH_OBR  = 0x03FFFFFC
FLASH_WRPR = 0xFFFFFFFF
read protection: off
watchdog: started by software
entering Stop: no reset
entering Standby: no reset
user data: Data0 = 0xFF, Data1 = 0xFF
write protection: none
```

These are the factory values: nothing protected, nothing special. The lesson then shows how a product changes them, for example to stop anyone from copying its program.

### What you will learn

- What the option bytes are and where they live.
- Why each byte is stored with its complement.
- What read protection does, and the price of removing it.
- The USER bits: a watchdog that cannot be switched off, resets on Stop and Standby.
- Write protection in groups of 4 pages.
- How to erase and program the option bytes, and why it needs a reset.

### Before you start

Lesson 14.1 (writing the flash), lesson 13.5 (Stop and Standby) and lesson 13.4 (the watchdog).

## In simple words

> The option bytes are the chip's "settings card", kept in a drawer next to the main flash. At every power-on the chip reads the card and sets itself up: may anyone read my program? should the watchdog start by itself? A program can rewrite the card, but the new settings only count after the next reset.

There are 16 bytes, from 0x1FFF F800. Eight are settings; the other eight are their **complements** (every bit flipped), so a damaged card is noticed: if a byte and its complement do not match, the chip sets OPTERR and uses safe values.

### Words to know

| Word | Meaning |
|---|---|
| Option bytes | 8 settings in a small flash area at 0x1FFF F800, each with its complement |
| RDP | Read protection byte: 0xA5 = off, anything else = on |
| USER | Watchdog and low-power reset choices |
| Data0, Data1 | Two free bytes for your own use |
| WRP0 to WRP3 | Write protection: one bit per 4 pages |
| FLASH_OBR | The register the chip fills from the option bytes at reset |
| OPTKEYR | The key register for the option bytes |

## How it works

### The layout

| Address | Low byte | High byte |
|---|---|---|
| 0x1FFF F800 | RDP | nRDP |
| 0x1FFF F802 | USER | nUSER |
| 0x1FFF F804 | Data0 | nData0 |
| 0x1FFF F806 | Data1 | nData1 |
| 0x1FFF F808 | WRP0 | nWRP0 |
| 0x1FFF F80A | WRP1 | nWRP1 |
| 0x1FFF F80C | WRP2 | nWRP2 |
| 0x1FFF F80E | WRP3 | nWRP3 |

The header file gives them a structure, `OB`, with eight 16-bit fields: `OB->RDP`, `OB->USER` and so on. The program checks each half-word: the low byte XOR the high byte must be 0xFF.

### Loaded at reset

The chip does not look at the option bytes while running. At reset it copies them into two registers, **FLASH_OBR** and **FLASH_WRPR**, and those are what control it. That is why a change only counts after a reset.

### Read protection

| RDP byte | Effect |
|---|---|
| 0xA5 | Off: the flash can be read by anything |
| any other value | On |

With protection on, the program still runs normally, but the flash can no longer be read by a debugger, by code running from RAM, or by the built-in boot loader. Someone with your product cannot copy the program out. The first 4 KB are also write-protected automatically.

Turning it **off** again is allowed, but the chip first erases the whole main flash: the program you wanted to protect is gone before anyone can read it. This is how a "locked" Blue Pill is recovered with STM32CubeProgrammer: it removes the protection and the board comes back empty.

### The USER byte

| Bit | Name | 1 (factory) | 0 |
|---|---|---|---|
| 0 | WDG_SW | the program starts the watchdog | the watchdog runs from reset and can never be stopped |
| 1 | nRST_STOP | entering Stop is normal | entering Stop resets the chip |
| 2 | nRST_STDBY | entering Standby is normal | entering Standby resets the chip |

A hardware watchdog (WDG_SW = 0) is a safety choice: even a program that crashes before it starts the watchdog will be reset. The two reset bits help when a product must never sleep by accident.

### Write protection

```bits
FLASH_WRPR (medium density)
31 WRP31 = 1 pages 124 to 127
1 WRP1 = 1 pages 4 to 7
0 WRP0 = 1 pages 0 to 3
```

Each of the 32 bits guards 4 pages (4 KB). A **0** bit protects; the factory value 0xFFFF FFFF protects nothing. Programming or erasing a protected page does nothing and sets WRPRTERR in FLASH_SR. Write protection guards a boot loader against a buggy update.

### Changing the option bytes

```flow
@caption The option bytes cannot be changed one at a time: copy, erase all, program all back, reset
copy[read the 8 values\ninto RAM] -> unlock[KEYR keys, then\nOPTKEYR keys: OPTWRE = 1]
unlock -> erase[OPTER + STRT:\nall 16 read 0xFF]
erase -> prog[OPTPG: write each value,\nthe chip adds the complement]
prog -> reset[reset: FLASH_OBR\ntakes the new values]
```

Two traps:

- After the erase, RDP reads 0xFF, which means **protection on**. Program 0xA5 back right away, or the next reset locks the chip.
- Each byte is written as a half-word with only the value in the low byte; the chip writes the complement itself.

Here is the routine that changes Data0 and keeps everything else. It is **not** run in this lesson's program:

```c
void ob_set_data0(uint8_t value) {
    /* 1. Keep a copy: the erase below clears all 16 option bytes at once */
    uint16_t rdp = OB->RDP & 0xFF, user = OB->USER & 0xFF, d1 = OB->Data1 & 0xFF;
    uint16_t wrp[4] = { OB->WRP0 & 0xFF, OB->WRP1 & 0xFF, OB->WRP2 & 0xFF, OB->WRP3 & 0xFF };

    /* 2. Unlock the FPEC, then the option bytes (same two keys, in OPTKEYR) */
    if (FLASH->CR & FLASH_CR_LOCK) { FLASH->KEYR = 0x45670123; FLASH->KEYR = 0xCDEF89AB; }
    FLASH->OPTKEYR = 0x45670123; FLASH->OPTKEYR = 0xCDEF89AB;        /* now CR.OPTWRE = 1 */

    /* 3. Erase the option bytes (they all read 0xFF afterwards: RDP 0xFF means protection ON!) */
    FLASH->CR |= FLASH_CR_OPTER;
    FLASH->CR |= FLASH_CR_STRT;
    flash_wait();
    FLASH->CR &= ~FLASH_CR_OPTER;

    /* 4. Program them back, one half-word each: write only the value, the chip adds the complement */
    FLASH->CR |= FLASH_CR_OPTPG;
    OB->RDP = rdp;   flash_wait();          /* 0xA5 keeps read protection off */
    OB->USER = user; flash_wait();
    OB->Data0 = value; flash_wait();
    OB->Data1 = d1;  flash_wait();
    OB->WRP0 = wrp[0]; flash_wait(); OB->WRP1 = wrp[1]; flash_wait();
    OB->WRP2 = wrp[2]; flash_wait(); OB->WRP3 = wrp[3]; flash_wait();
    FLASH->CR &= ~(FLASH_CR_OPTPG | FLASH_CR_OPTWRE);
    FLASH->CR |= FLASH_CR_LOCK;

    NVIC_SystemReset();                     /* FLASH_OBR shows the new values after the next reset */
}
```

The simulator does not model option-byte programming: it reads the factory values, and if this routine runs it says so instead.

## The registers, explained

### FLASH_OBR

```bits
FLASH_OBR
25:18 DATA1 = 0xFF user byte 1
17:10 DATA0 = 0xFF user byte 0
4 nRST_STDBY = 1 no reset on Standby
3 nRST_STOP = 1 no reset on Stop
2 IWDG_SW = 1 software watchdog
1 RDPRT = 0 read protection off
0 OPTERR = 0 option bytes are fine
```

0x03FF FFFC is exactly these values: bits 25 to 2 at 1, bits 1 and 0 at 0.

| Register / bit | Meaning |
|---|---|
| FLASH_OPTKEYR (0x4002 2008) | option byte keys: 0x45670123, 0xCDEF89AB |
| FLASH_CR.OPTWRE (bit 9) | option bytes may be written |
| FLASH_CR.OPTER (bit 5) | erase the option bytes |
| FLASH_CR.OPTPG (bit 4) | program the option bytes |
| FLASH_OBR (0x4002 201C) | values loaded at reset |
| FLASH_WRPR (0x4002 2020) | write protection loaded at reset |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static void uart_hex(uint32_t v, int digits) { uart_puts("0x"); for (int s = (digits - 1) * 4; s >= 0; s -= 4) uart_putc("0123456789ABCDEF"[(v >> s) & 15]); }

/* Each option byte is stored as a half-word: the value in the low byte, its complement in the high byte. */
static int ob_ok(uint16_t h) { return ((h ^ (h >> 8)) & 0xFF) == 0xFF; }

static void show(const char *name, uint16_t h) {
    uart_puts(name); uart_puts(" "); uart_hex(h & 0xFF, 2);
    uart_puts(ob_ok(h) ? " (complement ok)\r\n" : " (complement WRONG: OPTERR)\r\n");
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;

    /* 1. The option bytes as stored in the flash at 0x1FFFF800 */
    uart_puts("option bytes at 0x1FFFF800:\r\n");
    show("RDP  ", OB->RDP);
    show("USER ", OB->USER);
    show("Data0", OB->Data0);
    show("Data1", OB->Data1);
    show("WRP0 ", OB->WRP0);
    show("WRP1 ", OB->WRP1);
    show("WRP2 ", OB->WRP2);
    show("WRP3 ", OB->WRP3);

    /* 2. What the chip loaded from them at reset (FLASH_OBR and FLASH_WRPR) */
    uint32_t obr = FLASH->OBR, wrpr = FLASH->WRPR;
    uart_puts("FLASH_OBR  = "); uart_hex(obr, 8); uart_puts("\r\n");
    uart_puts("FLASH_WRPR = "); uart_hex(wrpr, 8); uart_puts("\r\n");

    uart_puts((obr & FLASH_OBR_RDPRT) ? "read protection: ON\r\n" : "read protection: off\r\n");
    uart_puts((obr & FLASH_OBR_IWDG_SW) ? "watchdog: started by software\r\n" : "watchdog: started by hardware at reset\r\n");
    uart_puts((obr & FLASH_OBR_nRST_STOP) ? "entering Stop: no reset\r\n" : "entering Stop: reset\r\n");
    uart_puts((obr & FLASH_OBR_nRST_STDBY) ? "entering Standby: no reset\r\n" : "entering Standby: reset\r\n");
    uart_puts("user data: Data0 = "); uart_hex((obr & FLASH_OBR_DATA0) >> FLASH_OBR_DATA0_Pos, 2);
    uart_puts(", Data1 = "); uart_hex((obr & FLASH_OBR_DATA1) >> FLASH_OBR_DATA1_Pos, 2); uart_puts("\r\n");

    int protected_pages = 0;
    for (int b = 0; b < 32; b++) if (!(wrpr & (1u << b))) protected_pages += 4;   /* a 0 bit protects 4 pages */
    if (protected_pages == 0) uart_puts("write protection: none\r\n");
    else { uart_puts("write-protected pages: "); uart_uint((uint32_t)protected_pages); uart_puts("\r\n"); }
    for (;;) { }
}
```

### Line by line

1. `ob_ok()` checks that the high byte is the complement of the low byte.
2. `show()` prints one option byte and whether its complement matches.
3. The first block reads the eight half-words through `OB`.
4. The second block reads FLASH_OBR and FLASH_WRPR and turns each bit into a sentence.
5. The loop counts the 0 bits in WRPR, each worth 4 pages.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-14-2)

### Step by step

1. Build and Run: all the factory values, all complements correct.
2. Compare FLASH_OBR with the option bytes: the same information, packed into one register.
3. Open the registers tab: the FLASH line shows the same OBR and WRPR, next to SR and CR (LOCK = 1, bit 7, so CR reads 0x0000 0080).

### Experiments

- **Call the routine.** Paste `ob_set_data0()` above `main` and call it at the end: the simulator says option-byte programming is not simulated, and the values stay. On a real Blue Pill, Data0 reads 0x42 after the reset.
- **Decode a protected chip.** Suppose FLASH_OBR reads 0x03FF FFFE. Which bit is set, and what does it mean? (RDPRT: read protection is on.)
- **Count protected pages.** Suppose WRPR reads 0xFFFF FFFC. Which pages are protected? (Bits 0 and 1 are 0: pages 0 to 7, the first 8 KB.)

## Mistakes the simulator catches

- **Writing OPTER or OPTPG.** "FLASH: option byte programming / erase is not simulated; the option bytes keep their factory values."
- **Writing FLASH_CR while locked.** "FLASH->CR is locked (LOCK = 1): unlock it with the two keys in FLASH->KEYR first."
- **A wrong key in KEYR.** "FLASH: a wrong key was written to FLASH->KEYR: the FPEC stays locked until the next reset (PM0075 2.3.1)."

Not caught (real board only): forgetting to program RDP = 0xA5 back after an option erase, which locks the chip at the next reset.

## Check yourself

1. Where are the option bytes, and how many are there?
2. Why is each one stored with its complement?
3. When do changes to the option bytes take effect?
4. What happens to the program when read protection is removed?
5. What does WDG_SW = 0 do?
6. FLASH_WRPR reads 0xFFFF FFFE. What is protected?

### Answers

1. At 0x1FFF F800: 8 settings plus 8 complements, 16 bytes.
2. To detect a damaged value: if they do not match, OPTERR is set.
3. After the next reset, when the chip copies them into FLASH_OBR and FLASH_WRPR.
4. The whole main flash is erased first, so the program is gone.
5. The independent watchdog starts at reset by itself and cannot be stopped.
6. Bit 0 is 0: pages 0 to 3, the first 4 KB.
