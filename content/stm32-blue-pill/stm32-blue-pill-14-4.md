---
id: stm32-blue-pill-14-4
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 200ms; expect serial "unique ID: 0x0067FF56 0x32413839 0x43154025\r\nshort serial number (the three words XORed): 0x7133874A"; expect serial "unit 0x49E3C2FB, software 0x49E3C2FB"; expect serial "the two agree, the unit is"
tested: 2026-12-15
seo_title: STM32F103 CRC calculation unit and 96-bit unique device ID: CRC-32 polynomial 0x04C11DB7, word order, checking the program flash, serial numbers on the Blue Pill
description: The STM32 Blue Pill's hardware CRC unit computes a CRC-32 (polynomial 0x04C11DB7, start 0xFFFFFFFF, one 32-bit word per write) about 20 times faster than software. Why its result differs from the zip CRC-32 and from the bytes of a string, how to check that the program in flash is intact, and how to read the 96-bit unique ID at 0x1FFFF7E8 for serial numbers and keys.
---
# The CRC unit and the unique ID

## What you will build

A program that uses two small features of the chip. First it reads the **unique ID**, a 96-bit number written at the factory that no other STM32 has. Then it uses the **CRC unit** to compute a check value: of a known text, then of the whole program stored in flash, and compares it with the same calculation done in software:

```text
unique ID: 0x0067FF56 0x32413839 0x43154025
short serial number (the three words XORed): 0x7133874A
CRC of "12345678": unit 0x49E3C2FB, software 0x49E3C2FB
program: 1208 bytes
CRC unit: 0xEFE9A831 in 3336 cycles
software: 0xEFE9A831 in 80059 cycles
the two agree, the unit is 23 times faster
```

The program size and its CRC depend on the compiler, so yours may differ; the first three lines should match. The ID shown is the simulator's example: a real Blue Pill shows its own.

### What you will learn

- What a CRC is and what it catches.
- The CRC unit: three registers, one word per write.
- Why the STM32's CRC-32 is not the zip CRC-32.
- How to check the program flash at start-up.
- Reading the unique ID, and what to use it for.
- Measuring code fairly with the cycle counter.

### Before you start

Lesson 14.1 (writing the flash) and lesson 4.3 (the DWT cycle counter).

## In simple words

> A CRC is a fingerprint of a block of data: a 32-bit number computed from every bit. Change one bit of the data and the fingerprint changes. Store the fingerprint next to the data, recompute it later, and you know whether the data is still the same.

The CRC unit is a small calculator built into the chip that does nothing else: write a 32-bit word into it, and its result is updated at once. A software loop needs 32 steps per word to do the same.

The **unique ID** is like a serial number engraved inside each chip: 96 bits that no other STM32F1 has. It is read-only and survives everything: erases, option bytes, new programs.

### Words to know

| Word | Meaning |
|---|---|
| CRC | Cyclic Redundancy Check: a check value computed by polynomial division |
| Polynomial | The divisor that defines a CRC: 0x04C11DB7 for CRC-32 |
| CRC->DR | Data register: write words in, read the result |
| CRC->CR | Control: RESET puts the result back to 0xFFFF FFFF |
| CRC->IDR | A free 8-bit register, not used by the calculation |
| Unique ID | 96 bits at 0x1FFF F7E8, different on every chip |

## How it works

### What a CRC catches

| Kind of damage | Caught by CRC-32? |
|---|---|
| any single wrong bit | always |
| any two wrong bits | always (for blocks up to many megabytes) |
| any burst of wrong bits up to 32 bits long | always |
| random damage | all but about 1 in 4 billion |

A simple sum of the bytes misses many of these: swapping two bytes leaves a sum unchanged, but not a CRC. A CRC is not a secret, though: anyone can recompute it after changing the data. It protects against accidents, not against an attacker.

### The CRC unit

```flow
@caption One write per word: the unit updates its result immediately
reset[CR = RESET:\nDR = 0xFFFFFFFF] -> write[DR = word 1, word 2, ...\n32-bit writes]
write -> write
write -> read[read DR:\nthe CRC of all words]
```

| Step | Code |
|---|---|
| Clock on | RCC->AHBENR \|= CRCEN (bit 6) |
| Start | CRC->CR = CRC_CR_RESET |
| Each word | CRC->DR = word |
| Result | x = CRC->DR |

The unit needs 4 bus cycles per word; a loop that loads the words takes longer than that anyway, so here it is about 11 cycles per word, against about 265 for the software loop.

### Which CRC-32?

There are many CRC-32 variants. They share the polynomial but differ in the details:

| Variant | Bit order | Final XOR | "12345678" gives |
|---|---|---|---|
| STM32 CRC unit (= CRC-32/MPEG-2 on bytes packed MSB first) | most significant bit first | none | 0x49E3 C2FB |
| zip, Ethernet, PNG ("CRC-32") | least significant bit first (reflected) | 0xFFFF FFFF | 0x9AE0 DAAF |

And the unit takes **words**, not bytes. The text "12345678" in memory is the bytes 0x31, 0x32, 0x33, ... and the Cortex-M3 is little-endian, so reading them as a word gives 0x3433 3231: the first character ends up in the low byte. The program packs the words by hand, 0x3132 3334, so that the first character goes in first. Fed the little-endian way, the same text gives 0xFEFC 54F9. None of them is wrong; a PC tool and the board just have to agree on the same recipe.

### Checking the program

The linker script defines `_etext`, the end of the code and constants. Computing the CRC from 0x0800 0000 to `_etext` and comparing it with a value stored at build time tells the program, at every start, that its flash is intact. In a product, the expected value is added after compiling (by a script), usually at the end of the image. Here the program compares the unit with software instead.

### Measuring fairly

The compiler may move a calculation that has no side effect: our first try measured the software loop as 2 cycles, because the compiler moved it out from between the two CYCCNT reads. Making the result and `words` `volatile` pins the calculation between them: volatile accesses keep their order.

### The unique ID

```bits
Unique ID (96 bits)
95:64 UID[2] = 0x43154025 at 0x1FFFF7F0
63:32 UID[1] = 0x32413839 at 0x1FFFF7EC
31:0 UID[0] = 0x0067FF56 at 0x1FFFF7E8
```

ST builds it from manufacturing data (wafer lot, wafer and position); the reference manual only promises that it is unique. Uses:

| Use | How |
|---|---|
| A serial number in a log or a USB descriptor | print all 96 bits, or a hash of them |
| Telling boards apart on one bus | a short value: the three words XORed |
| Tying a licence key to one chip | a key computed from the ID on a PC |

The short 32-bit value is convenient but could, rarely, be equal on two chips; for anything that must never clash, keep all 96 bits.

## The registers, explained

```bits
CRC->CR
0 RESET = 0 write 1: DR = 0xFFFFFFFF
```

| Register | Address | Meaning |
|---|---|---|
| CRC->DR | 0x4002 3000 | write: a word to add; read: the result |
| CRC->IDR | 0x4002 3004 | an 8-bit scratch byte, kept by RESET |
| CRC->CR | 0x4002 3008 | RESET (bit 0) |
| RCC->AHBENR | 0x4002 1014 | CRCEN (bit 6) |
| UID | 0x1FFF F7E8 | 3 read-only words |
| Flash size | 0x1FFF F7E0 | 16 bits, in KB (lesson 14.1) |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static void uart_hex(uint32_t v) { uart_puts("0x"); for (int s = 28; s >= 0; s -= 4) uart_putc("0123456789ABCDEF"[(v >> s) & 15]); }

#define UID ((const volatile uint32_t *)UID_BASE)   /* 96 bits at 0x1FFFF7E8: three words */

/* The CRC unit: CRC-32, polynomial 0x04C11DB7, starts at 0xFFFFFFFF, one 32-bit word per write, most significant bit first */
static uint32_t crc_hw(const uint32_t *p, uint32_t words) {
    CRC->CR = CRC_CR_RESET;                          /* back to 0xFFFFFFFF */
    while (words--) CRC->DR = *p++;
    return CRC->DR;
}

/* The same calculation in software: 32 shifts per word */
static uint32_t crc_sw(const uint32_t *p, uint32_t words) {
    uint32_t c = 0xFFFFFFFFu;
    while (words--) {
        c ^= *p++;
        for (int i = 0; i < 32; i++) c = (c & 0x80000000u) ? (c << 1) ^ 0x04C11DB7u : (c << 1);
    }
    return c;
}

extern uint32_t _etext;                              /* from the linker script: the end of the code and constants */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    RCC->AHBENR |= RCC_AHBENR_CRCEN;                 /* the CRC unit's clock */
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;

    /* 1. The unique ID */
    uint32_t id0 = UID[0], id1 = UID[1], id2 = UID[2];
    uart_puts("unique ID: "); uart_hex(id0); uart_putc(' '); uart_hex(id1); uart_putc(' '); uart_hex(id2); uart_puts("\r\n");
    uart_puts("short serial number (the three words XORed): "); uart_hex(id0 ^ id1 ^ id2); uart_puts("\r\n");

    /* 2. A known value: the text "12345678", packed most significant byte first */
    static const uint32_t text[2] = { 0x31323334, 0x35363738 };   /* '1' '2' '3' '4', '5' '6' '7' '8' */
    uart_puts("CRC of \"12345678\": unit "); uart_hex(crc_hw(text, 2));
    uart_puts(", software "); uart_hex(crc_sw(text, 2)); uart_puts("\r\n");

    /* 3. The program itself: from the start of the flash to the end of the code */
    const uint32_t *start = (const uint32_t *)0x08000000;
    volatile uint32_t words = ((uint32_t)&_etext - 0x08000000u) / 4;   /* volatile: read where it is used, so each calculation stays between its two CYCCNT reads */
    uart_puts("program: "); uart_uint(words * 4); uart_puts(" bytes\r\n");

    uint32_t t = DWT->CYCCNT;
    volatile uint32_t a = crc_hw(start, words);     /* volatile: stored before the next CYCCNT read */
    uint32_t hw_cycles = DWT->CYCCNT - t;
    t = DWT->CYCCNT;
    volatile uint32_t b = crc_sw(start, words);
    uint32_t sw_cycles = DWT->CYCCNT - t;

    uart_puts("CRC unit: "); uart_hex(a); uart_puts(" in "); uart_uint(hw_cycles); uart_puts(" cycles\r\n");
    uart_puts("software: "); uart_hex(b); uart_puts(" in "); uart_uint(sw_cycles); uart_puts(" cycles\r\n");
    uart_puts(a == b ? "the two agree, " : "they DIFFER, ");
    uart_puts("the unit is "); uart_uint(sw_cycles / hw_cycles); uart_puts(" times faster\r\n");
    for (;;) { }
}
```

### Line by line

1. `crc_hw()` resets the unit, writes each word, and reads the result.
2. `crc_sw()` does the same with shifts: XOR the word in, then 32 times shift left, and XOR the polynomial when the top bit falls out.
3. `main()` turns on the CRC clock (AHB bus, not APB) and the cycle counter.
4. It reads the three UID words and XORs them into a short serial number.
5. It checks both functions on a known text.
6. It computes the CRC of the program from 0x0800 0000 to `_etext`, timing each way.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-14-4)

### Step by step

1. Build and Run: the ID, the text CRC, the program CRC, and the speed.
2. Check the text CRC with a PC tool set to "CRC-32/MPEG-2" on the text 12345678: 0x49E3 C2FB.
3. Change one character in the program (a comment does not count: it does not reach the flash) and run again: the program CRC changes completely.

### Experiments

- **Little-endian words.** Replace the `text` array by `static const char str[8] = "12345678"; const uint32_t *text = (const uint32_t *)str;`. Both give 0xFEFC 54F9: a different value, because the bytes go in a different order.
- **Forget the clock.** Remove the CRCEN line: the unit reads 0, "they DIFFER", and the simulator says the unit was written with its clock off.
- **Remove volatile.** Take `volatile` off `words`: the software time drops to a few cycles, which is impossible. The compiler moved the work.
- **The device ID.** Print `DBGMCU->IDCODE`: it reads 0. On the STM32F103 this register can only be read with a debugger attached (errata sheet ES096), so the flash size and the unique ID are the reliable identifiers.

## Mistakes the simulator catches

- **Using the CRC unit without its clock.** "The CRC unit was written while its clock is off: set RCC->AHBENR bit 6 (CRCEN) first. Until then it ignores writes and reads 0."
Not caught, because both are legal: feeding the words in the other byte order, or comparing with a value from a PC tool that uses another CRC-32 variant. Check your recipe once against a known value, as this program does with "12345678".

## Check yourself

1. What does a CRC protect against, and what not?
2. Which register returns the unit to its starting value, and what is that value?
3. Why does the STM32 give a different CRC-32 from a zip tool for the same bytes?
4. Why did the program pack "1234" as 0x3132 3334?
5. Where is the unique ID, and how long is it?
6. Why make the CRC result `volatile` when timing it?

### Answers

1. Accidental damage (bit errors, bursts); not deliberate changes, since anyone can recompute it.
2. CR.RESET; DR becomes 0xFFFF FFFF.
3. The zip CRC-32 is reflected (least significant bit first) and inverted at the end; the unit is neither.
4. So the first character goes in first: the unit takes each word most significant bit first, and a little-endian load would put the first character last.
5. At 0x1FFF F7E8: 96 bits, three 32-bit words.
6. So the compiler cannot move the calculation outside the two cycle-counter reads.
