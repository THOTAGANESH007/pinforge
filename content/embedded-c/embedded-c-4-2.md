---
id: embedded-c-4-2
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green; led P2.0 red
test: run 300ms; expect uart0 "offsetof(gpio_t, SET) = 0x18"; expect uart0 "GPIO1->SET is at 0x2009C038"; expect uart0 "GPIO2->SET is at 0x2009C058"; expect uart0 "same as the header: yes"; mark; run 2100ms; expect period P1.18 500ms 3%; expect period P2.0 1000ms 3%
tested: 2026-12-22
seo_title: A struct over a peripheral - how chip headers describe registers in C, built by hand
description: Build the GPIO register block of the LPC1768 as your own C struct, with volatile members and reserved words for the gaps, point it at each port's base address, and write one led_toggle() function that works on any port. The same technique as every vendor and CMSIS header.
---
# A struct over a peripheral

## What you will build

Your own description of the LPC1768's GPIO block: a struct with one member per register, and two pointers that place it over port 1 and port 2. One function, `led_toggle()`, then blinks a green LED on P1.18 and a red LED on P2.0, on two different ports:

```text
offsetof(gpio_t, SET) = 0x18
GPIO1->SET is at 0x2009C038
GPIO2->SET is at 0x2009C058
same as the header: yes
```

The green LED blinks at 2 Hz, the red one at 1 Hz.

### What you will learn

- How a block of registers maps onto a struct, member by member.
- How reserved words fill the gaps in a register map.
- How a pointer to a struct places it at a base address.
- Why one driver function can serve every copy of a peripheral.
- That this is exactly how `lpc17xx.h`, and CMSIS headers in general, are written.

### Before you start

Lessons 3.2 (registers as addresses) and 4.1 (structs, offsets and `->`).

## In simple words

> The registers of a peripheral sit side by side in memory, in a fixed order. A struct also lays its members side by side, in a fixed order. Make a struct whose members match the registers, put it at the peripheral's address, and each member *is* a register.

Lesson 3.2 defined one macro per register. That works, but the LPC1768 has five GPIO ports with the same eight registers each: forty macros. With a struct you describe the block once, then each port is one pointer: `GPIO1`, `GPIO2`. And a function that takes a `gpio_t *` works on any port you give it.

Think of five identical blocks of flats. You draw one floor plan; to visit flat 3 in block 2, you take the plan to block 2's address and walk to flat 3. The plan is the struct, the block's address is the base, the flat is the member.

### Words to know

| Word | Meaning |
|---|---|
| Register block | All the registers of one peripheral, at neighbouring addresses |
| Base address | The address of the first register of the block |
| Reserved | Addresses in a block with no register: they must not be used |
| `typedef` | Gives a type a short name: `gpio_t` instead of `struct gpio` |
| Instance | One copy of a peripheral: port 1 and port 2 are two GPIO instances |
| CMSIS | Arm's standard for Cortex-M headers and core functions |

## How it works

### Read the register map

From the LPC1768 user manual, the fast GPIO registers of one port, as offsets from its base:

| Offset | Register | Size |
|---|---|---|
| 0x00 | FIODIR | 4 bytes |
| 0x04 to 0x0F | (reserved: 3 words) | 12 bytes |
| 0x10 | FIOMASK | 4 bytes |
| 0x14 | FIOPIN | 4 bytes |
| 0x18 | FIOSET | 4 bytes |
| 0x1C | FIOCLR | 4 bytes |

| Port | Base address |
|---|---|
| Port 0 | 0x2009 C000 |
| Port 1 | 0x2009 C020 |
| Port 2 | 0x2009 C040 |

### Turn it into a struct

```c
typedef struct {
    volatile uint32_t DIR;          /* 0x00 */
    uint32_t          RESERVED[3];  /* 0x04 to 0x0F: nothing there */
    volatile uint32_t MASK;         /* 0x10 */
    volatile uint32_t PIN;          /* 0x14 */
    volatile uint32_t SET;          /* 0x18 */
    volatile uint32_t CLR;          /* 0x1C */
} gpio_t;
```

Three things make it correct:

1. **Every register is a `volatile uint32_t`**: 4 bytes, and every access really happens (lesson 3.3).
2. **The gap is filled.** `RESERVED[3]` takes up the 12 bytes between DIR and MASK, so MASK lands at 0x10. Forget it and every register after DIR is 12 bytes off.
3. **No padding.** All members are 4 bytes, so the compiler adds none (lesson 4.1). `offsetof(gpio_t, SET)` proves it: 0x18, exactly the manual's offset.

### Place it at the base address

```c
#define GPIO1 ((gpio_t *)0x2009C020)
#define GPIO2 ((gpio_t *)0x2009C040)
```

`GPIO1` is a pointer to a `gpio_t` at port 1's base. `GPIO1->SET` is the member at offset 0x18 from 0x2009 C020: address 0x2009 C038. The compiler does the addition; the code says what it means.

### One function for every port

```c
static void led_toggle(gpio_t *port, uint32_t mask) {
    if (port->PIN & mask) port->CLR = mask;
    else                  port->SET = mask;
}
led_toggle(GPIO1, 1u << 18);
led_toggle(GPIO2, 1u << 0);
```

The function does not know or care which port it works on: it receives the base address and finds each register by offset. This is how every real driver handles several copies of a peripheral: four UARTs, three I²C buses, four timers, one function each.

### Compare with the header

`lpc17xx.h` contains, almost word for word:

```c
typedef struct { volatile uint32_t FIODIR, RESERVED0[3], FIOMASK, FIOPIN, FIOSET, FIOCLR; } LPC_GPIO_TypeDef;
#define LPC_GPIO1 ((LPC_GPIO_TypeDef *)0x2009C020)
```

Different names, same layout, same addresses. The program checks it: `&GPIO1->SET == &LPC_GPIO1->FIOSET`.

### Where you will see this

Every vendor header (NXP, ST, TI, Microchip) and every CMSIS device header is built this way, with `__IO`, `__I` and `__O` as short names for `volatile`. Driver libraries pass `UART_TypeDef *` or `LPC_UART_TypeDef *` pointers around, exactly like `gpio_t *` here.

### On a real board

Some peripherals are wider or narrower than 32 bits per register, or have registers that only accept 8-bit or 16-bit accesses. Their structs use `volatile uint8_t` or `uint16_t` members and explicit reserved bytes to keep the offsets right; the UART block in `lpc17xx.h` is an example. Always check the offsets with `offsetof()` against the manual.

## The registers, explained

```bits
gpio_t at 0x2009C020 (port 1)
31:0 DIR = offset 0x00
31:0 SET = offset 0x18 (0x2009C038)
31:0 CLR = offset 0x1C (0x2009C03C)
```

| Member | Port 1 address | Port 2 address |
|---|---|---|
| `DIR` | 0x2009 C020 | 0x2009 C040 |
| `PIN` | 0x2009 C034 | 0x2009 C054 |
| `SET` | 0x2009 C038 | 0x2009 C058 |
| `CLR` | 0x2009 C03C | 0x2009 C05C |

## The code

```c
#include <stdint.h>
#include <stddef.h>
#include "lpc17xx.h"        /* used for the UART, SysTick, and the comparison */

/* ---- UART0 at 9600 8N1, and printing functions (lesson 1.4) ---- */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_hex(uint32_t v, int digits) { puts_("0x"); for (int s = (digits - 1) * 4; s >= 0; s -= 4) putc_("0123456789ABCDEF"[(v >> s) & 0xF]); }

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

/* our own description of one GPIO port: the user manual's register map */
typedef struct {
    volatile uint32_t DIR;          /* 0x00 */
    uint32_t          RESERVED[3];  /* 0x04 to 0x0F */
    volatile uint32_t MASK;         /* 0x10 */
    volatile uint32_t PIN;          /* 0x14 */
    volatile uint32_t SET;          /* 0x18 */
    volatile uint32_t CLR;          /* 0x1C */
} gpio_t;

#define GPIO1 ((gpio_t *)0x2009C020)
#define GPIO2 ((gpio_t *)0x2009C040)

/* works on any port: it only needs the port's address and the pin's mask */
static void led_toggle(gpio_t *port, uint32_t mask) {
    if (port->PIN & mask) port->CLR = mask;
    else                  port->SET = mask;
}

#define GREEN (1u << 18)            /* P1.18 */
#define RED   (1u << 0)             /* P2.0 */

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    puts_("offsetof(gpio_t, SET) = "); put_hex(offsetof(gpio_t, SET), 2); puts_("\r\n");
    puts_("GPIO1->SET is at "); put_hex((uint32_t)&GPIO1->SET, 8); puts_("\r\n");
    puts_("GPIO2->SET is at "); put_hex((uint32_t)&GPIO2->SET, 8); puts_("\r\n");
    puts_("same as the header: ");
    puts_(&GPIO1->SET == &LPC_GPIO1->FIOSET && &GPIO2->CLR == &LPC_GPIO2->FIOCLR ? "yes\r\n" : "no\r\n");

    GPIO1->DIR |= GREEN;
    GPIO2->DIR |= RED;
    for (uint32_t step = 0; ; step++) {
        led_toggle(GPIO1, GREEN);                 /* every 250 ms: 2 Hz */
        if (step % 2) led_toggle(GPIO2, RED);     /* every 500 ms: 1 Hz */
        delay_ms(250);
    }
}
```

### Line by line

1. `gpio_t` is the register map as a struct: six members and a 3-word gap, every register `volatile`.
2. `GPIO1` and `GPIO2` cast each port's base address to a `gpio_t *`.
3. `led_toggle()` reads the pin through `port->PIN` and writes `port->CLR` or `port->SET`, on whatever port it was given.
4. The first print shows the SET member's offset, 0x18, worked out by the compiler from the struct.
5. The next two print the full addresses of SET on each port; the fourth compares them with the header's.
6. In the loop, the green LED toggles every 250 ms and the red one every other step, 500 ms.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-4-2)

### Step by step

1. Build and Run. Check the four lines against the tables above.
2. Watch the two LEDs: green twice as fast as red.
3. **Signals ▾ > Logic Analyzer**: P1.18 has a 500 ms period, P2.0 a 1 s period.

### Experiments

- **Forget the gap.** Remove the `RESERVED[3]` line. The offset of SET becomes 0x0C, the LEDs stop blinking, and the comparison says "no": every register after DIR now points 12 bytes too low.
- **A third port.** Add `#define GPIO0 ((gpio_t *)0x2009C000)` and blink an LED on P0.22 (add one with + Add a part) with the same `led_toggle()`.
- **Use the header's type.** Change `led_toggle()` to take `LPC_GPIO_TypeDef *` and use `FIOPIN`, `FIOSET`, `FIOCLR`. Call it with `LPC_GPIO1`: same behaviour, same machine code.

## Mistakes the simulator catches

- **A missing reserved block.** What you see: writes land on the wrong registers; a pin you never touched changes direction. Fix: fill every gap of the register map, and check offsets with `offsetof()`.
- **A member without volatile.** What you see: in an optimised build, a loop waiting on `port->PIN` never sees the change. Fix: every register member is `volatile`.
- **The wrong base address.** What you see: the LED on another port blinks, or nothing does. Fix: copy the base from the manual's table of instances.

## Check yourself

1. Why does `gpio_t` need `uint32_t RESERVED[3]`?
2. Port 3's base is 0x2009 C060. At what address is its FIOCLR?
3. What does `GPIO2->PIN` compile to, in plain words?
4. Why can one `led_toggle()` drive LEDs on two different ports?
5. Why is there no padding in `gpio_t`?

### Answers

1. The manual has no registers at offsets 0x04 to 0x0F; the 12 bytes keep MASK at 0x10 and every later register at its correct offset.
2. 0x2009 C07C (base + 0x1C).
3. A read of the 32-bit word at 0x2009 C054 (port 2's base + 0x14).
4. It receives the port's base address as a pointer, and finds each register at the same offset from any base.
5. Every member is 4 bytes wide, so each one is already aligned.
