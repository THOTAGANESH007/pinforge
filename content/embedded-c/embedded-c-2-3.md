---
id: embedded-c-2-3
course: embedded-c
status: published
writer: PinForge team
circuit: bar P2.0 8
test: run 250ms; expect bits P2.0 8 = 0x00; run 500ms; expect bits P2.0 8 = 0x05; run 500ms; expect bits P2.0 8 = 0x25; run 500ms; expect bits P2.0 8 = 0xA5; run 500ms; expect bits P2.0 8 = 0xA3; expect uart0 "speed = 5     -> 0x05"; expect uart0 "mode = 2      -> 0x25"; expect uart0 "enable = 1    -> 0xA5"; expect uart0 "speed = 3     -> 0xA3"; run 500ms; expect uart0 "read back: speed 3, mode 2, enable 1"; expect uart0 "PINSEL0: P0.2 has function 1 (TXD0)"
tested: 2026-12-22
seo_title: Bit fields in registers - read-modify-write in C with masks and shifts
description: Most register settings are not one bit but a field of two, three or more bits. How to write a value into a field without touching its neighbours (clear with a shifted mask, then OR in the shifted value), how to read a field back, and the LPC1768 PINSEL registers as a real example.
---
# Fields of several bits: read-modify-write

## What you will build

A made-up "control byte" with three fields, shown on eight LEDs, that the program changes one field at a time:

```bits
ctrl
7 enable = 1 bit
5:4 mode = 2 bits, 0 to 3
2:0 speed = 3 bits, 0 to 7
```

```text
speed = 5     -> 0x05
mode = 2      -> 0x25
enable = 1    -> 0xA5
speed = 3     -> 0xA3
read back: speed 3, mode 2, enable 1
PINSEL0: P0.2 has function 1 (TXD0)
```

The fourth line is the important one: the speed changes from 5 to 3, and the mode and enable bits survive. Then the program reads a real register field, P0.2's function in PINSEL0.

### What you will learn

- What a field is, and how to describe it: a position and a width.
- The read-modify-write recipe: clear the field, then OR in the new value.
- How to read a field: shift it down, then mask it.
- Why the value must be masked before it is shifted in.
- How the LPC1768's PINSEL registers use 2-bit fields for every pin.

### Before you start

Lesson 2.2: set, clear and test one bit.

## In simple words

> A field is a group of neighbouring bits that together hold one number. To change it, you first wipe just those bits, then write the new number into the gap.

Many settings need more than on/off: a pin has four possible functions (2 bits), a timer has eight speeds (3 bits). The chip packs several such settings into one 32-bit register, side by side. Writing one of them must not disturb its neighbours.

Think of a form with boxes for date, month and year printed in one row. To correct the month, you white out the month boxes only, then write the new month in them. You do not tear up the form.

### Words to know

| Word | Meaning |
|---|---|
| Field | A group of neighbouring bits holding one value |
| Position | The lowest bit of the field (its bit 0) |
| Width | How many bits the field has |
| Field mask | A number with 1s in all the field's bits, at bit 0 (for 3 bits: 0x7) |
| Read-modify-write | Read the register, change some bits, write it back |

## How it works

### Describe a field: position and width

| Field | Bits | Position | Width | Mask (at bit 0) | Values |
|---|---|---|---|---|---|
| speed | 2:0 | 0 | 3 | 0x7 | 0 to 7 |
| mode | 5:4 | 4 | 2 | 0x3 | 0 to 3 |
| enable | 7 | 7 | 1 | 0x1 | 0 or 1 |

A field of w bits has the mask 2ʷ − 1: 1 bit → 0x1, 2 bits → 0x3, 3 bits → 0x7, 4 bits → 0xF.

### Write a field: clear, then OR

To put the value `v` into a field at position `p` with mask `m`:

```c
reg = (reg & ~(m << p)) | ((v & m) << p);
```

Read it from the inside out, for "mode = 2" (p = 4, m = 0x3) on ctrl = 0x05:

| Part | Value | Meaning |
|---|---|---|
| `m << p` | 0011 0000 | the field's bits, in place |
| `~(m << p)` | 1100 1111 | everything except the field |
| `reg & ~(m << p)` | 0000 0101 | the field wiped, the rest kept |
| `(v & m) << p` | 0010 0000 | the new value, in place |
| OR of the two | 0010 0101 | 0x25 |

Why both steps? An OR alone can only turn bits **on**. Changing speed from 5 (101) to 3 (011) needs bit 2 turned **off**: only the clear does that. Skip it and you get 101 | 011 = 111, speed 7.

### Why mask the value too

`(v & m)` makes sure a value that is too big cannot spill into the next field. Writing speed = 9 (1001) without the mask would put a 1 into bit 3, a bit that belongs to someone else. With the mask, 9 & 7 = 1: still wrong, but at least the damage stays inside the field. Good code also checks the value before writing.

### Read a field: shift down, then mask

```c
v = (reg >> p) & m;
```

For ctrl = 0xA3 and the mode field: 1010 0011 >> 4 is 0000 1010; & 0x3 gives 10, which is 2. The shift brings the field to bit 0, the mask throws away the fields above it.

### A real one: PINSEL

Each LPC1768 pin can have up to four functions, chosen by a 2-bit field in a PINSEL register. Pin P0.n of P0.0 to P0.15 uses bits 2n+1:2n of PINSEL0:

```bits
PINSEL0 (part)
7:6 P0.3 = 01 RXD0
5:4 P0.2 = 01 TXD0
3:2 P0.1 = 00 GPIO
1:0 P0.0 = 00 GPIO
```

That is exactly what the first line of `uart0_init()` has been doing since lesson 1.2: it clears bits 7:4 (`& ~(0xFu << 4)`) and ORs in 01 for each pin. Now you can read it.

### Where you will see this

Almost every configuration register: a UART's word length (2 bits), a timer's prescaler, an ADC's channel select (3 bits), a clock divider. Datasheets draw them as boxes with a bit range, such as "bits 5:4", exactly like the diagrams here.

### On a real board

Some fields have values marked "reserved": writing them can make a peripheral misbehave on real silicon. Reading the field table in the manual before writing a field is part of the job; the simulator warns about several such writes.

## The registers, explained

| Register | Field | Bits | Our value | Meaning |
|---|---|---|---|---|
| `LPC_GPIO2->FIOPIN` | P2.0 to P2.7 | 7:0 | ctrl | The eight LEDs show the control byte |
| `LPC_PINCON->PINSEL0` | P0.2 function | 5:4 | 01 | TXD0, the UART's transmit pin |
| `LPC_PINCON->PINSEL0` | P0.3 function | 7:6 | 01 | RXD0 |

Showing `ctrl` on the LEDs is itself a field write: the field is bits 7:0 of FIO2PIN, and pins P2.8 to P2.13 must keep their levels.

## The code

```c
#include <stdint.h>
#include "lpc17xx.h"

/* ---- UART0 at 9600 8N1, and printing functions (lesson 1.4) ---- */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_dec(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }
static void put_hex(uint32_t v, int digits) { puts_("0x"); for (int s = (digits - 1) * 4; s >= 0; s -= 4) putc_("0123456789ABCDEF"[(v >> s) & 0xF]); }

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

/* write v into the field at position p with mask m; read it back */
static uint32_t field_set(uint32_t reg, uint32_t m, uint32_t p, uint32_t v) {
    return (reg & ~(m << p)) | ((v & m) << p);
}
static uint32_t field_get(uint32_t reg, uint32_t m, uint32_t p) {
    return (reg >> p) & m;
}

/* the control byte's fields: mask and position */
#define SPEED_M  0x7u
#define SPEED_P  0
#define MODE_M   0x3u
#define MODE_P   4
#define EN_M     0x1u
#define EN_P     7

static uint32_t ctrl;

static void show(const char *what) {
    LPC_GPIO2->FIOPIN = field_set(LPC_GPIO2->FIOPIN, 0xFFu, 0, ctrl);   /* bits 7:0 only */
    puts_(what); puts_(" -> "); put_hex(ctrl, 2); puts_("\r\n");
    delay_ms(500);
}

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_GPIO2->FIODIR |= 0xFF;

    for (;;) {
        ctrl = 0;                                       show("all zero     ");
        ctrl = field_set(ctrl, SPEED_M, SPEED_P, 5);    show("speed = 5    ");
        ctrl = field_set(ctrl, MODE_M, MODE_P, 2);      show("mode = 2     ");
        ctrl = field_set(ctrl, EN_M, EN_P, 1);          show("enable = 1   ");
        ctrl = field_set(ctrl, SPEED_M, SPEED_P, 3);    show("speed = 3    ");

        puts_("read back: speed ");  put_dec(field_get(ctrl, SPEED_M, SPEED_P));
        puts_(", mode ");            put_dec(field_get(ctrl, MODE_M, MODE_P));
        puts_(", enable ");          put_dec(field_get(ctrl, EN_M, EN_P));
        puts_("\r\nPINSEL0: P0.2 has function "); put_dec(field_get(LPC_PINCON->PINSEL0, 0x3u, 4));
        puts_(" (TXD0)\r\n");
        delay_ms(500);
    }
}
```

### Line by line

1. `field_set()` is the recipe: `reg & ~(m << p)` wipes the field, `(v & m) << p` is the new value in place, and `|` joins them.
2. `field_get()` shifts the field down to bit 0 and masks it.
3. The six `#define` lines name each field's mask and position, so the calls read like the bit diagram.
4. `show()` copies `ctrl` onto P2.0 to P2.7 with a field write of 8 bits at position 0, so P2.8 and above are untouched, prints it, and waits.
5. In the loop, each line changes one field. The last one changes speed from 5 to 3; mode and enable keep their values.
6. The read-back lines take each field out again with `field_get()`.
7. The last line reads a real field: bits 5:4 of PINSEL0, set to 01 by `uart0_init()`.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-2-3)

### Step by step

1. Build and Run. Watch the LED bar: speed on the three right-hand LEDs (P2.0 to P2.2), mode on P2.4 and P2.5, enable on P2.7.
2. At "speed = 3", check that P2.4, P2.5 and P2.7 do not flicker.
3. Open the CPU Registers tab and find PINSEL0: bits 7:4 read 0101.

### Experiments

- **Skip the clear.** In `field_set()`, return `reg | ((v & m) << p)`. The last step shows speed 7 instead of 3: OR cannot turn bits off.
- **Skip the value mask.** Remove `& m` and set speed to 9. Bit 3, outside the field, lights up.
- **A new field.** Add a 1-bit field "alarm" at bit 3 and set it. Check it does not touch speed.

## Mistakes the simulator catches

- **Forgetting to clear the field.** What you see: a field can only go up, never down. Why: OR only sets bits. Fix: clear first.
- **Clearing with the wrong width.** What you see: a neighbouring setting changes. Why: a 2-bit field cleared with `0x7` also clears the bit above it. Fix: the mask is 2ʷ − 1 for a width of w.
- **Forgetting to shift when reading.** What you see: mode reads 32 instead of 2. Why: `reg & (m << p)` keeps the field in place, not at bit 0. Fix: `(reg >> p) & m`.

## Check yourself

1. What is the mask of a 4-bit field, and of a 6-bit field?
2. Write the line that puts 3 into a 2-bit field at bits 9:8 of `r`.
3. `r` is 0x5C. What is the field at bits 4:2?
4. Why is `r |= (v << p)` not enough to change a field?
5. Which bits of PINSEL0 choose the function of P0.10?

### Answers

1. 0xF and 0x3F.
2. `r = (r & ~(0x3u << 8)) | ((3u & 0x3u) << 8);`
3. 0x5C is 0101 1100; bits 4:2 are 111, which is 7.
4. OR can only turn bits on; bits that must become 0 stay 1.
5. Bits 21:20 (2 × 10 + 1 and 2 × 10).
