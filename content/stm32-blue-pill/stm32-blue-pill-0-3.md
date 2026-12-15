---
id: stm32-blue-pill-0-3
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 20ms; expect low PC13; run 200ms; expect low PC13; expect reg 0x40021018 & 0x10 = 0x10
tested: 2026-12-15
seo_title: STM32 registers in C: how the CMSIS header and its structures work
description: How ST's CMSIS header turns raw addresses into GPIOC->CRH, what the _Msk and _Pos bit names mean, how to set, clear and change register fields safely, and PinForge's gpio_cfg() helper.
---
# Registers in C: the CMSIS header

## What you will build

The LED program again, now written the way real STM32 code is written: with the names from the header file `stm32f1.h` instead of raw addresses. Before lighting the LED, the program proves to itself that the friendly name `GPIOC->BRR` is exactly the address 0x4001 1014 from lesson 0.2.

Along the way you learn the four bit operations every register line in this course uses, and how to change one field of a register without touching its neighbours.

### What you will learn

- How a C structure maps a whole peripheral onto its block of addresses.
- What `GPIOC->CRH` really compiles to.
- How the header names bits: `RCC_APB2ENR_IOPCEN`, `_Pos` and `_Msk`.
- The four operations: set a bit, clear a bit, toggle a bit, change a field.
- Why read-modify-write can go wrong, and when a plain write is better.
- What PinForge's `gpio_cfg()` helper does, so you can use it with confidence.

### Before you start

Lesson 0.2: the memory map, base addresses and offsets.

## In simple words

> A header file is a phone book: it gives every register a name, so you call `GPIOC->BRR` instead of dialling 0x4001 1014.

Writing addresses by hand works, but it is slow and easy to get wrong. One mistyped digit and the program writes to the wrong peripheral, with no error from the compiler.

ST solves this once for everybody. Its header file lists every peripheral of the chip, every register inside it, and every bit inside every register, with the names from the reference manual. The format follows **CMSIS** (Cortex Microcontroller Software Interface Standard), a set of rules from Arm, so headers from different chip makers look alike.

The trick that makes it neat is a C **structure**: a template that lays out the registers of a peripheral in order, at their offsets. Place the template on the peripheral's base address, and each field of the structure lands on its register.

### Words to know

| Word | Meaning |
|---|---|
| Header file | A `.h` file with names and definitions that other files `#include` |
| CMSIS | Arm's standard for chip headers and core functions |
| Structure (`struct`) | A group of variables laid out one after the other in memory |
| `->` | Reaches a field of a structure through a pointer |
| Mask | A number with 1s on the bits you care about |
| Field | A group of bits inside a register with one meaning, such as MODE13 |
| Read-modify-write | Read a register, change some bits, write it back |

## How it works

### A structure laid over an address

Here is (a simplified copy of) the GPIO part of the header:

```c
typedef struct {
    volatile uint32_t CRL;    /* offset 0x00 */
    volatile uint32_t CRH;    /* offset 0x04 */
    volatile uint32_t IDR;    /* offset 0x08 */
    volatile uint32_t ODR;    /* offset 0x0C */
    volatile uint32_t BSRR;   /* offset 0x10 */
    volatile uint32_t BRR;    /* offset 0x14 */
    volatile uint32_t LCKR;   /* offset 0x18 */
} GPIO_TypeDef;

#define GPIOC ((GPIO_TypeDef *)0x40011000u)
```

Each `uint32_t` takes 4 bytes, so the fields land at offsets 0, 4, 8, 0x0C, 0x10, 0x14 and 0x18: exactly the register offsets in RM0008. `GPIOC` is the base address 0x4001 1000 turned into a pointer to that structure. `GPIOC->BRR` therefore means "the field BRR of the structure at 0x4001 1000", which is address 0x4001 1000 + 0x14 = 0x4001 1014.

The compiler produces the same machine code as the raw pointer of lesson 0.2: a structure costs nothing at run time. It only saves you from mistakes.

The same template serves all three ports, because they are identical blocks:

| Name | Base |
|---|---|
| `GPIOA` | 0x4001 0800 |
| `GPIOB` | 0x4001 0C00 |
| `GPIOC` | 0x4001 1000 |

### Bit names: _Pos, _Msk and the plain name

For every bit or field, the header defines three names. For IOPCEN, bit 4 of RCC_APB2ENR:

| Name | Value | Use |
|---|---|---|
| `RCC_APB2ENR_IOPCEN_Pos` | 4 | the bit's position |
| `RCC_APB2ENR_IOPCEN_Msk` | `1 << 4` = 0x10 | a mask with 1s on the field |
| `RCC_APB2ENR_IOPCEN` | the same as `_Msk` | what you normally write |

For a field wider than one bit, such as MODE13 (bits 21:20 of GPIOC_CRH), `_Msk` has two 1s: `GPIO_CRH_MODE13_Msk` is `3 << 20`. So `RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;` reads exactly like the reference manual: "set IOPCEN in APB2ENR".

### The four bit operations

Almost every line of register code is one of these:

| Goal | C | Example |
|---|---|---|
| Set a bit (make it 1) | `REG \|= mask;` | `RCC->APB2ENR \|= RCC_APB2ENR_IOPCEN;` |
| Clear a bit (make it 0) | `REG &= ~mask;` | `RCC->APB2ENR &= ~RCC_APB2ENR_IOPCEN;` |
| Toggle a bit | `REG ^= mask;` | `GPIOC->ODR ^= 1u << 13;` |
| Change a field | `REG = (REG & ~fieldMask) \| (value << pos);` | the CRH line below |

The last one is the most important on the STM32, because pin settings are 4-bit fields: you must clear the old four bits before putting in the new ones. Setting without clearing mixes old and new bits: if CNF13 was 01 and you OR in 10, you get 11, a value you never asked for.

Worked example, PC13 from its reset value to a push-pull output at 2 MHz:

| Step | Bits 23:20 of CRH | |
|---|---|---|
| After reset | 0100 | floating input |
| `& ~(0xFu << 20)` | 0000 | cleared |
| `\| (0x2u << 20)` | 0010 | output, 2 MHz, push-pull |

### When read-modify-write goes wrong

`REG |= mask;` is three steps for the CPU: read, change, write. If an interrupt changes the same register between the read and the write, the write puts back the old value and the interrupt's change is lost. For GPIO pins this is a real risk, and the STM32 has an answer: BSRR and BRR, which set or clear pins in **one write** with no read (lesson 1.4). For configuration registers that you set once at start-up, read-modify-write is fine.

### Core registers come from CMSIS too

The header also names the core's blocks, the same on every Cortex-M3: `SysTick->LOAD`, `NVIC->ISER[0]`, `SCB->VTOR`, and functions such as `NVIC_EnableIRQ()`. You will use them from Module 4 on.

### gpio_cfg(): PinForge's small helper

Because "clear four bits, set four bits" in CRL or CRH is so common, PinForge's `stm32f1.h` adds one helper that is not part of ST's header:

```c
static inline void gpio_cfg(GPIO_TypeDef *g, int pin, uint32_t nib) {
    volatile uint32_t *r = pin < 8 ? &g->CRL : &g->CRH;   /* pins 0-7 in CRL, 8-15 in CRH */
    int s = (pin & 7) * 4;                                /* the field's position */
    *r = (*r & ~(0xFu << s)) | (nib << s);
}
```

with names for the common values: `GPIO_OUT_PP_2MHZ` (0x2), `GPIO_IN_PULL` (0x8), `GPIO_AF_PP_2MHZ` (0xA) and more. `gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);` does exactly what the CRH line in this lesson does. Lesson 1.2 shows every value; later lessons use the helper to keep the code short. It is plain C, so on a real board you can copy it into any project.

## The registers, explained

The same three registers as in lessons 0.1 and 0.2. What changes is how we name them:

| Raw address (lesson 0.2) | Header name | Field names used |
|---|---|---|
| 0x4002 1018 | `RCC->APB2ENR` | `RCC_APB2ENR_IOPCEN` (bit 4) |
| 0x4001 1004 | `GPIOC->CRH` | `GPIO_CRH_MODE13` (bits 21:20), `GPIO_CRH_CNF13` (bits 23:22) |
| 0x4001 1014 | `GPIOC->BRR` | bit 13 |

```bits
GPIOC_CRH
23:22 CNF13 = 00 push-pull
21:20 MODE13 = 10 output, 2 MHz
```

`GPIO_CRH_MODE13_1` is the header's name for the upper bit of MODE13 (bit 21): setting it alone, after clearing the field, gives MODE13 = 10.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;                     /* set IOPCEN: port C gets its clock */

    /* change one field: clear PC13's CNF and MODE bits, then set MODE13 = 10 (output, 2 MHz) */
    GPIOC->CRH = (GPIOC->CRH & ~(GPIO_CRH_CNF13_Msk | GPIO_CRH_MODE13_Msk)) | GPIO_CRH_MODE13_1;

    /* the name and the address are the same thing */
    if ((uint32_t)&GPIOC->BRR == 0x40011014u)
        GPIOC->BRR = 1u << 13;                              /* PC13 LOW: LED on */
    for (;;) { }
}
```

### Line by line

1. `#include "stm32f1.h"` brings in the structures, the base addresses and the bit names.
2. `RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;` is "set a bit". `RCC` is the structure at 0x4002 1000; `APB2ENR` is its field at offset 0x18.
3. The CRH line is "change a field" with the header's masks: `GPIO_CRH_CNF13_Msk | GPIO_CRH_MODE13_Msk` is `0xF << 20`, the four bits of PC13. Then `GPIO_CRH_MODE13_1` (bit 21) makes MODE13 = 10.
4. `&GPIOC->BRR` is the address of the BRR field. Comparing it with 0x40011014 shows that the name and the raw address are one and the same.
5. `GPIOC->BRR = 1u << 13;` is a plain write, no read: BRR only acts on the bits written as 1.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-0-3)

### Step by step

1. Press **Build**, then **Run**. The LED lights: `&GPIOC->BRR` is 0x4001 1014.
2. Open the **CPU Registers** tab. GPIOC's CRH reads 0x4424 4444: PC13's nibble is 2 (output, 2 MHz) and every other pin keeps the reset value 4 (floating input).

### Experiments

- **Use the helper.** Replace the CRH line with `gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);`. Same result, one short line.
- **Set without clearing.** Replace the CRH line with `GPIOC->CRH |= 0x2u << 20;`. The field becomes 0110 (the old CNF bit 01 stays): an open-drain output. It still pulls LOW, so the LED still lights here, but the setting is not what you asked for. Check it in the CPU Registers tab.
- **Toggle.** Add `GPIOC->ODR ^= 1u << 13;` after the BRR line. PC13 goes back HIGH: the LED goes dark.

## Mistakes the simulator catches

- **`|=` on a field without clearing it first.** What you see: a mode or configuration you never asked for, shown in the CPU Registers tab. Why: OR can only add 1s. Fix: `(REG & ~mask) | value`, or `gpio_cfg()`.
- **`~` forgotten when clearing.** `REG &= mask;` keeps only your bits and clears every other one. Fix: `REG &= ~mask;`.
- **A bit name from another register.** `RCC->APB1ENR |= RCC_APB2ENR_IOPCEN;` compiles fine but sets bit 4 of APB1ENR, which is not port C. Fix: the name's middle part must match the register: `APB2ENR_...` goes into `APB2ENR`.
- **Mixing up `1 << 13` and `13`.** `GPIOC->BRR = 13;` clears pins 0, 2 and 3 (13 is binary 1101), not pin 13. Fix: shift: `1u << 13`.

## Check yourself

1. Why does the field `BRR` land at offset 0x14 in `GPIO_TypeDef`?
2. What is the address of `GPIOA->IDR`?
3. Write the line that clears bit 4 of `RCC->APB2ENR`.
4. What is the difference between `RCC_APB2ENR_IOPCEN_Pos` and `RCC_APB2ENR_IOPCEN`?
5. Why must a 4-bit pin field be cleared before it is set?
6. Why is BRR written with `=` and not `|=`?

### Answers

1. The six 32-bit fields before it (CRL, CRH, IDR, ODR, BSRR) take 4 bytes each: 5 × 4 = 20 = 0x14.
2. 0x4001 0800 + 0x08 = 0x4001 0808.
3. `RCC->APB2ENR &= ~RCC_APB2ENR_IOPCEN;`
4. `_Pos` is the bit number (4); the plain name is the mask (`1 << 4`, 0x10).
5. OR only turns bits on; old 1s would stay and mix with the new value.
6. Writing 0 to BRR does nothing, so a plain write changes only the pins you name, with no read first.
