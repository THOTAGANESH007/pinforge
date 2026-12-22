---
id: embedded-c-1-4
course: embedded-c
status: published
writer: PinForge team
test: run 600ms; expect uart0 "dec   hex    binary"; expect uart0 "  0 = 0x00 = 0b0000 0000"; expect uart0 " 13 = 0x0D = 0b0000 1101"; expect uart0 "128 = 0x80 = 0b1000 0000"; expect uart0 "255 = 0xFF = 0b1111 1111"; expect uart0 "1000 = 0x03E8 = 0b0000 0011 1110 1000"
tested: 2026-12-22
seo_title: Embedded C lab - print numbers over UART in decimal, hex and binary (no printf)
description: Lab for Module 1. Write your own put_dec(), put_hex() and put_bin() for the LPC1768 serial port, without printf, and print a table of numbers in all three bases. The tools every later lesson uses to look inside a program.
---
# Lab: print numbers over UART

## What you will build

Three small functions that turn a number into text, and a table they print over the serial port:

```text
dec   hex    binary
  0 = 0x00 = 0b0000 0000
  1 = 0x01 = 0b0000 0001
  9 = 0x09 = 0b0000 1001
 13 = 0x0D = 0b0000 1101
 16 = 0x10 = 0b0001 0000
100 = 0x64 = 0b0110 0100
127 = 0x7F = 0b0111 1111
128 = 0x80 = 0b1000 0000
255 = 0xFF = 0b1111 1111
1000 = 0x03E8 = 0b0000 0011 1110 1000
```

No `printf()`: on a microcontroller it costs several kilobytes of flash and needs a library set up for the serial port. Writing your own takes twenty lines and teaches you how numbers become digits.

### What you will learn

- How to send text over the UART, one character at a time.
- How to turn a number into decimal digits with `% 10` and `/ 10`.
- How to print hexadecimal by taking 4 bits at a time.
- How to print binary, bit by bit, with a space every 4 bits.
- How to pad a number to a fixed width so columns line up.

### Before you start

Lessons 1.1 to 1.3. Shifts and masks (`>>`, `&`) are used here in their simplest form; Module 2 explains them fully.

## In simple words

> A number inside the chip is just bits. To show it, you must turn it into characters, '0' to '9' and 'A' to 'F', and send those one by one.

The serial port (UART) sends one character at a time, 8 bits each, over a single wire. The Serial Monitor at the other end shows each one as a letter. So printing 13 really means sending the two characters '1' and '3'.

Think of a bank counter where every note must be handed over separately: you cannot pass "1234 rupees" as one object; you count out the notes one at a time. Our functions count out the digits.

### Words to know

| Word | Meaning |
|---|---|
| UART | Universal asynchronous receiver-transmitter: the serial port |
| Baud rate | Bits per second on the wire; 9600 here |
| Character | One letter or digit, sent as one byte (its ASCII code) |
| ASCII | The table of codes: '0' is 48, 'A' is 65 |
| Digit | One symbol of a number: 0–9 in decimal, 0–F in hex |
| Nibble | 4 bits: one hex digit |
| Padding | Spaces or zeros added so numbers have the same width |

## How it works

### Plan the functions on paper first

| Function | Input | Output for 13 | Idea |
|---|---|---|---|
| `putc_(c)` | one character | the character | wait until the UART is ready, then send |
| `puts_(s)` | some text | the text | send characters until the end of the text |
| `put_dec(v, w)` | a number, a width | " 13" | divide by 10 again and again |
| `put_hex(v, n)` | a number, n digits | "0x0D" | take 4 bits at a time, from the top |
| `put_bin(v, n)` | a number, n bits | "0b0000 1101" | take 1 bit at a time, from the top |

### Decimal: digits come out backwards

`v % 10` is the last digit; `v / 10` removes it. For 1000:

| Step | v | v % 10 | digit | v / 10 |
|---|---|---|---|---|
| 1 | 1000 | 0 | '0' | 100 |
| 2 | 100 | 0 | '0' | 10 |
| 3 | 10 | 0 | '0' | 1 |
| 4 | 1 | 1 | '1' | 0: stop |

The digits come out last-first: 0, 0, 0, 1. So we store them in a small array and send it backwards. A `do ... while` loop (not `while`) makes sure 0 still prints one digit, '0'.

The digit becomes a character by adding it to `'0'`: in ASCII the digits are in order, so `'0' + 7` is `'7'`.

### Hex: 4 bits per digit

One hex digit is exactly 4 bits, so there is no division: shift the wanted nibble down and mask it.

```bits
0x03E8 = 1000
15:12 digit 3 = 0x0 (v >> 12) & 0xF
11:8 digit 2 = 0x3 (v >> 8) & 0xF
7:4 digit 1 = 0xE (v >> 4) & 0xF
3:0 digit 0 = 0x8 v & 0xF
```

The nibble, 0 to 15, picks a character from the text `"0123456789ABCDEF"`: the text is an array, and `"0123456789ABCDEF"[14]` is `'E'`.

### Binary: 1 bit per digit

The same idea with 1 bit: for each bit from the top, `(v >> b) & 1` is 0 or 1, and we send '0' or '1'. A space every 4 bits makes it readable: `0b0000 1101` is much easier to check against `0x0D` than `0b00001101`.

### Sending one character

```flow
@dir right
@caption putc_(): wait for room, then hand the byte to the UART
w{THRE = 1?\n(room to send)} -> send[THR = c] : yes
w -> w : no, wait
```

The UART can only take a new character when its transmit register is empty: the THRE bit of LSR tells us. At 9600 baud a character takes about 1 ms, which is an eternity for the CPU, so `putc_()` mostly waits.

### Where you will see this

Every firmware engineer has functions like these. Printing values over a serial port is still the most common way to see inside a running program, on a bench, in a test rig, or from a device in the field through a service connector.

### On a real board

The same code prints on a real LPC1768 board: connect a USB-to-serial adapter to P0.2 (TXD0) and P0.3 (RXD0) and open a terminal at 9600 baud, 8 data bits, no parity, 1 stop bit (8N1). Many LPC1768 boards already route UART0 to their USB connector.

## The registers, explained

The UART set-up is the subject of a whole module in the LPC1768 course. For this lab, what each line does:

| Line | Register | What it does |
|---|---|---|
| `PINSEL0 ...` | PINSEL0 bits 7:4 | P0.2 and P0.3 become TXD0 and RXD0 instead of GPIO |
| `LCR = LCR_DLAB \| 3` | LCR | 8 data bits, no parity, 1 stop bit; open the divisor registers |
| `DLL = 6; DLM = 0; FDR = ...` | DLL, DLM, FDR | 9600 baud from the 1 MHz peripheral clock after reset |
| `LCR = 3` | LCR | Close the divisor registers, keep 8N1 |
| `FCR = 7` | FCR | Turn the FIFOs on and empty them |
| `LSR & LSR_THRE` | LSR bit 5 | 1 when there is room for the next character |
| `THR = c` | THR | The character to send |

## The code

Try to write `put_dec()`, `put_hex()` and `put_bin()` yourself first, with the steps in "Try it" below. Then compare with this solution.

```c
#include <stdint.h>
#include "lpc17xx.h"

/* ---- UART0 at 9600 8N1 (the peripheral clock is 1 MHz after reset) ---- */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);  /* P0.2 TXD0, P0.3 RXD0 */
    LPC_UART0->LCR = LCR_DLAB | 3;       /* 8N1, open the divisor latch */
    LPC_UART0->DLL = 6;
    LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1;     /* 9600 baud */
    LPC_UART0->LCR = 3;                  /* close the latch */
    LPC_UART0->FCR = 7;                  /* FIFOs on and empty */
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }

/* a number in decimal, padded with spaces to at least `width` characters */
static void put_dec(uint32_t v, int width) {
    char d[10];                          /* 4294967295 has 10 digits */
    int n = 0;
    do { d[n++] = '0' + v % 10; v /= 10; } while (v);
    while (width-- > n) putc_(' ');
    while (n) putc_(d[--n]);             /* the digits came out last-first */
}

/* a number in hexadecimal, `digits` digits, with 0x in front */
static void put_hex(uint32_t v, int digits) {
    puts_("0x");
    for (int s = (digits - 1) * 4; s >= 0; s -= 4)
        putc_("0123456789ABCDEF"[(v >> s) & 0xF]);
}

/* a number in binary, `bits` bits, a space every 4 bits */
static void put_bin(uint32_t v, int bits) {
    puts_("0b");
    for (int b = bits - 1; b >= 0; b--) {
        putc_(((v >> b) & 1) ? '1' : '0');
        if (b > 0 && b % 4 == 0) putc_(' ');
    }
}

static const uint8_t values[] = { 0, 1, 9, 13, 16, 100, 127, 128, 255 };

int main(void) {
    uart0_init();
    puts_("dec   hex    binary\r\n");
    for (uint32_t i = 0; i < sizeof values; i++) {
        put_dec(values[i], 3); puts_(" = ");
        put_hex(values[i], 2); puts_(" = ");
        put_bin(values[i], 8); puts_("\r\n");
    }
    put_dec(1000, 3); puts_(" = "); put_hex(1000, 4); puts_(" = "); put_bin(1000, 16); puts_("\r\n");
    for (;;) { }
}
```

### Line by line

1. `uart0_init()` sets up the serial port once; the table above explains each line.
2. `putc_()` waits for THRE, then writes the character into THR. `puts_()` repeats it until the 0 at the end of the text.
3. `put_dec()` collects digits with `% 10` and `/ 10`, adds spaces in front if the number is shorter than `width`, then sends the digits backwards.
4. `while (width-- > n)` sends one space for each missing character: for 13 with width 3, one space.
5. `put_hex()` starts with the top nibble: for 2 digits, shift by 4 then 0; for 4 digits, by 12, 8, 4, 0.
6. `put_bin()` sends one character per bit, from the top, and a space after every fourth bit except the last.
7. `values[]` is `const`, so it stays in flash (lesson 3.4). `sizeof values` is its size in bytes: 9, one per `uint8_t`.
8. The last line prints 1000, which needs 4 hex digits and 16 bits. Its decimal is longer than the width 3, so it gets no padding and the columns shift: that is how padding behaves.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-1-4)

### Your task, step by step

1. Start from `uart0_init()`, `putc_()` and `puts_()`, and print `Hello` to check the serial port.
2. Write `put_dec(v, width)` without the padding first. Print 0, 7, 13 and 1000. Check that 0 prints "0", not nothing.
3. Add the padding. Print 7 and 13 with width 3: "  7" and " 13".
4. Write `put_hex(v, digits)`. Check 255 gives `0xFF` and 1000 with 4 digits gives `0x03E8`.
5. Write `put_bin(v, bits)`. Check 13 gives `0b0000 1101`.
6. Print the table, and compare it line by line with the one at the top of this lab.

### Experiments

- **Signed numbers.** Write `put_int(int32_t v)`: print '-' and the size of the number when it is negative (lesson 1.3 has one).
- **Leading zeros.** Give `put_dec()` a fill character, so it can print `007`.
- **A live value.** Print the value of `LPC_GPIO1->FIOPIN` in hex once a second, and change a pin with a button.

## Mistakes the simulator catches

- **Not waiting for THRE.** What you see: letters go missing in the Serial Monitor. Why: a new character overwrote the previous one before it was sent. Fix: wait for THRE before every write to THR.
- **`while` instead of `do ... while`.** What you see: the number 0 prints as nothing. Why: the loop test `v != 0` fails at once. Fix: `do { ... } while (v);` runs at least once.
- **Digits the wrong way round.** What you see: 1000 prints as `0001`. Why: `% 10` gives the last digit first. Fix: store the digits and send them backwards.
- **`d[9]` instead of `d[10]`.** What you see: numbers of 10 digits corrupt other variables. Why: the array is one byte too short. Fix: 10 digits for any `uint32_t`.

## Check yourself

1. Why do embedded programs often avoid `printf()`?
2. What are `1234 % 10` and `1234 / 10` in C?
3. Which character is `'0' + 5`?
4. How many hex digits does a `uint32_t` need, and how many bits is one hex digit?
5. What do `(0xB6 >> 4) & 0xF` and `0xB6 & 0xF` give?

### Answers

1. It costs kilobytes of flash, and it needs a library set up to send its output to the serial port.
2. 4 and 123 (integer division drops the remainder).
3. `'5'`: in ASCII the digits '0' to '9' are in order.
4. 8 hex digits; one hex digit is 4 bits.
5. 0xB (11) and 0x6 (6): the top nibble and the bottom nibble of 0xB6.
