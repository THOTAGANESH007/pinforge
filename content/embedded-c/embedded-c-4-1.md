---
id: embedded-c-4-1
course: embedded-c
status: published
writer: PinForge team
test: run 900ms; expect uart0 "sizeof(struct loose)  = 12"; expect uart0 "sizeof(struct tight)  = 8"; expect uart0 "sizeof(struct packed) = 6"; expect uart0 "loose: id at 0, value at 4, flags at 8"; expect uart0 "tight: value at 0, id at 4, flags at 5"; expect uart0 "sensor 2: 2150, flags 0x01"; expect uart0 "after mark_bad(&log[1]): flags 0x80"
tested: 2026-12-22
seo_title: Structs in embedded C - members, padding, alignment, offsetof and struct pointers
description: How a C struct groups related values, how it is laid out in memory with padding for alignment, why the order of members changes its size, what packed structs cost, and how functions work on structs through pointers with the -> operator. Measured with sizeof and offsetof on the LPC1768.
---
# Structs and how they sit in memory

## What you will build

A program that lays three versions of the same struct out in memory and measures them, then uses an array of structs as a small sensor log:

```text
sizeof(struct loose)  = 12
sizeof(struct tight)  = 8
sizeof(struct packed) = 6
loose: id at 0, value at 4, flags at 8
tight: value at 0, id at 4, flags at 5
sensor 2: 2150, flags 0x01
after mark_bad(&log[1]): flags 0x80
```

Three structs with exactly the same members, three different sizes. By the end of this lesson you will know where every byte went.

### What you will learn

- How to declare a struct, make variables of it and use its members.
- What alignment is, and why the compiler adds padding bytes.
- How the order of members changes the size of a struct.
- What `offsetof()` tells you, and why it matters for registers.
- What a packed struct saves and what it costs.
- How to pass a struct to a function by pointer, and use `->`.

### Before you start

Lessons 1.3 (type sizes) and 3.1 (pointers).

## In simple words

> A struct is a form with named boxes. Each box has its own type and size, and the compiler lines the boxes up in memory in the order you wrote them, adding empty space where a box needs to start at a tidy address.

Embedded programs keep related values together: a sensor's ID, its last reading and its status flags; a date's day, month and year. A struct lets you pass all of it as one thing. And, as lesson 4.2 shows, a struct laid over a block of registers is exactly how the chip header describes each peripheral, so knowing the layout byte by byte is not optional.

Think of parking a mixed line of vehicles in bays marked every 4 metres: a lorry takes a whole bay, a motorbike half of one. If a motorbike is followed by a lorry, the lorry cannot start halfway through a bay, so there is a gap. Put the lorries first and the motorbikes after, and the gaps disappear.

### Words to know

| Word | Meaning |
|---|---|
| Struct | A type that groups named members of different types |
| Member | One named field of a struct |
| Alignment | A rule that a 4-byte value starts at an address divisible by 4 |
| Padding | Unused bytes the compiler adds to keep members aligned |
| `offsetof(type, member)` | The distance in bytes from the start of the struct to the member |
| Packed | A struct with no padding |
| `->` | Member access through a pointer: `p->value` means `(*p).value` |

## How it works

### Declaring and using a struct

```c
struct reading {
    uint32_t value;
    uint8_t  id;
    uint8_t  flags;
};

struct reading r = { .value = 2150, .id = 2, .flags = 0x01 };
r.value = 2200;          /* a member, with a dot */
```

`.value = 2150` is a "designated initialiser": it names each member, so the order does not matter and nothing is forgotten silently.

### Alignment and padding

The Cortex-M3 reads a `uint32_t` fastest, and in some cases only, when its address is a multiple of 4. So the compiler aligns every member to its own size: a `uint32_t` at a multiple of 4, a `uint16_t` at a multiple of 2, a `uint8_t` anywhere. A struct as a whole is also padded at the end so that in an array, every element's first member is aligned too.

**struct loose** (id, value, flags):

```text
offset  0   1   2   3   4   5   6   7   8   9  10  11
        id  pad pad pad value value value value flags pad pad pad
```

`value` cannot start at offset 1, so three padding bytes follow `id`. After `flags`, three more pad the struct to 12, a multiple of 4. Six useful bytes, six wasted.

**struct tight** (value, id, flags):

```text
offset  0     1     2     3     4   5     6   7
        value value value value id  flags pad pad
```

Same members, biggest first: 8 bytes, only 2 of padding.

| Struct | Order | Size | Padding |
|---|---|---|---|
| loose | 1 + 4 + 1 | 12 | 6 |
| tight | 4 + 1 + 1 | 8 | 2 |
| packed | 1 + 4 + 1, no padding | 6 | 0 |

Rule of thumb: order members from the largest to the smallest.

### Packed structs: small, but slower and risky

`__attribute__((packed))` tells GCC to add no padding at all: 6 bytes. The price: `value` now sits at offset 1, so reading it needs several byte loads stitched together, and a pointer to it is misaligned. Packed structs are for data whose layout is fixed from outside, such as a radio packet or a file header, not for everyday variables.

### offsetof: where a member really is

`offsetof(struct loose, value)` is 4: a number the compiler works out, with no running code. It is how you check that a struct matches a layout you were given: a register map, a packet format, a sensor's data sheet.

### Structs, pointers and ->

Passing a struct by value copies all of it onto the stack. Passing a pointer copies 4 bytes and lets the function change the original:

```c
static void mark_bad(struct reading *r) {
    r->flags |= 0x80;     /* the same as (*r).flags |= 0x80 */
}
mark_bad(&log[1]);
```

`r->flags` is just shorthand for `(*r).flags`. You have used `->` since lesson 1.1: `LPC_GPIO1->FIOSET` is a member of a struct reached through a pointer.

### Where you will see this

Configuration blocks passed to drivers (`uart_config_t`), log records, message packets, calibration data, and every peripheral in every chip header. Saving RAM by reordering members is a classic quick win on small chips.

### On a real board

The layout is set by the compiler and the core, not the board, so it is the same on any LPC1768 or other Cortex-M3. It can differ between compilers or CPU families, which is why data sent between devices is packed or written byte by byte, never sent as a raw struct.

## The registers, explained

No register is used here except the UART. The link with registers is next lesson's subject: a register block is a struct whose members are all `volatile uint32_t`, with no padding because every member is already 4 bytes wide.

| Struct | Members | Why no padding |
|---|---|---|
| Port 1's GPIO block | DIR, 3 reserved words, MASK, PIN, SET, CLR | Every member is 4 bytes, so each one is already aligned |

## The code

```c
#include <stdint.h>
#include <stddef.h>                 /* offsetof */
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
static void put_hex2(uint32_t v) { puts_("0x"); putc_("0123456789ABCDEF"[(v >> 4) & 0xF]); putc_("0123456789ABCDEF"[v & 0xF]); }

/* the same three members in three layouts */
struct loose  { uint8_t id; uint32_t value; uint8_t flags; };
struct tight  { uint32_t value; uint8_t id; uint8_t flags; };
struct __attribute__((packed)) packed { uint8_t id; uint32_t value; uint8_t flags; };

/* the log uses the tight layout */
struct reading { uint32_t value; uint8_t id; uint8_t flags; };

static struct reading log[3] = {
    { .value = 1980, .id = 0, .flags = 0x00 },
    { .value = 2075, .id = 1, .flags = 0x00 },
    { .value = 2150, .id = 2, .flags = 0x01 },
};

/* change a reading in place: the function gets its address */
static void mark_bad(struct reading *r) {
    r->flags |= 0x80;
}

int main(void) {
    uart0_init();

    puts_("sizeof(struct loose)  = "); put_dec(sizeof(struct loose));  puts_("\r\n");
    puts_("sizeof(struct tight)  = "); put_dec(sizeof(struct tight));  puts_("\r\n");
    puts_("sizeof(struct packed) = "); put_dec(sizeof(struct packed)); puts_("\r\n");

    puts_("loose: id at ");  put_dec(offsetof(struct loose, id));
    puts_(", value at ");    put_dec(offsetof(struct loose, value));
    puts_(", flags at ");    put_dec(offsetof(struct loose, flags)); puts_("\r\n");
    puts_("tight: value at "); put_dec(offsetof(struct tight, value));
    puts_(", id at ");         put_dec(offsetof(struct tight, id));
    puts_(", flags at ");      put_dec(offsetof(struct tight, flags)); puts_("\r\n");

    puts_("sensor "); put_dec(log[2].id); puts_(": "); put_dec(log[2].value);
    puts_(", flags "); put_hex2(log[2].flags); puts_("\r\n");

    mark_bad(&log[1]);
    puts_("after mark_bad(&log[1]): flags "); put_hex2(log[1].flags); puts_("\r\n");

    for (;;) { }
}
```

### Line by line

1. `<stddef.h>` provides `offsetof()`.
2. `struct loose`, `struct tight` and `struct packed` hold the same three members in different layouts; `__attribute__((packed))` removes all padding.
3. `struct reading` is the layout chosen for real use: largest member first.
4. `log[3]` is an array of structs, filled with designated initialisers.
5. `mark_bad()` receives a pointer and sets bit 7 of the original's `flags` with `->`.
6. The `sizeof` and `offsetof` lines print the layouts, worked out by the compiler.
7. `log[2].id` and `log[2].value` read members of an array element with a dot.
8. `mark_bad(&log[1])` passes the element's address; afterwards `log[1].flags` is 0x80.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-4-1)

### Step by step

1. Build and Run. Read the seven lines.
2. Draw `struct loose` on paper, byte by byte, and check every offset against the output.
3. Build Log: the **data** size includes the log, 3 × 8 = 24 bytes.

### Experiments

- **A uint16_t member.** Add `uint16_t temp;` at the end of `struct tight`. Predict the new size before you build (it is 8, not 10: `temp` fits in the padding at offset 6).
- **Copying.** Write `struct reading copy = log[2]; copy.value = 0;` and print `log[2].value`. It is unchanged: assignment copies the whole struct.
- **Pass by value.** Change `mark_bad()` to take `struct reading r` (no pointer) and use `r.flags`. The original's flags stay 0x00: the function changed a copy.

## Mistakes the simulator catches

- **Sending a struct as raw bytes.** What you see: the receiver gets the wrong values. Why: it may lay the struct out differently, or the padding bytes hold garbage. Fix: send members one by one, or use a packed struct with a defined byte order.
- **A pointer to a packed member.** What you see: a compiler warning ("taking address of packed member"), and on some chips a fault. Fix: copy the member into a normal variable first.
- **Assuming sizeof is the sum of the members.** What you see: a buffer sized "1 + 4 + 1 = 6" overflows with a 12-byte struct. Fix: always use `sizeof`.

## Check yourself

1. Why does the compiler put padding after `id` in `struct loose`?
2. What is the size of `struct { uint8_t a; uint16_t b; uint8_t c; }`, and of the same members ordered `b, a, c`?
3. What does `offsetof()` give, and when is it calculated?
4. What does `p->x` mean, written without `->`?
5. Why is a packed struct a poor choice for ordinary variables?

### Answers

1. `value` is a 4-byte member and must start at an offset divisible by 4.
2. 6 bytes: a at 0, one pad byte, b at 2, c at 4, one pad byte at the end. Ordered b, a, c it is 4 bytes: b at 0, a at 2, c at 3, no padding.
3. The distance in bytes from the start of the struct to the member; the compiler works it out at build time.
4. `(*p).x`.
5. Its misaligned members need extra instructions to read and write, and pointers to them are unsafe.
